import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerEnv } from "@/lib/env";
import { ApiError } from "@/lib/errors/api-error";
import {
  grantEntitlementsForProduct,
  revokeEntitlementsForProduct,
} from "@/modules/entitlements/service";
import {
  canTransitionPaymentStatus,
  mapMidtransStatus,
  matchesExactIdrAmount,
  verifyMidtransSignature,
  type NormalizedPaymentStatus,
} from "./midtrans";
import type { MidtransWebhookPayload } from "./schemas";

export async function createCheckoutOrder(userId: string, productId: string) {
  const admin = createAdminClient();
  const { data: product, error: prodErr } = await admin
    .from("products")
    .select("id, code, name, amount_idr, currency, is_active")
    .eq("id", productId)
    .eq("is_active", true)
    .maybeSingle();

  if (prodErr) throw new ApiError("Failed to load product", 500, "DB_ERROR");
  if (!product) throw new ApiError("Product not found", 404, "NOT_FOUND");

  const orderId = `LH-${randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase()}`;

  const { data: payment, error: payErr } = await admin
    .from("payments")
    .insert({
      order_id: orderId,
      user_id: userId,
      product_id: product.id,
      amount_idr: product.amount_idr,
      currency: product.currency,
      provider: "midtrans",
      status: "pending",
    })
    .select("id, order_id, amount_idr, currency, status, created_at")
    .single();

  if (payErr || !payment) {
    throw new ApiError("Failed to create payment order", 500, "DB_ERROR");
  }

  // Note: Live Midtrans Snap token request is intentionally deferred until
  // MIDTRANS_SERVER_KEY and sandbox/production credentials are configured.
  return {
    payment,
    product: { id: product.id, code: product.code, name: product.name },
    gatewayConfigured: Boolean(getServerEnv().MIDTRANS_SERVER_KEY),
  };
}

export async function processMidtransWebhook(payload: MidtransWebhookPayload) {
  const env = getServerEnv();
  if (!env.MIDTRANS_SERVER_KEY) {
    throw new ApiError("Payment gateway not configured", 503, "GATEWAY_UNAVAILABLE");
  }

  const isValidSignature = verifyMidtransSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount,
    signatureKey: payload.signature_key,
    serverKey: env.MIDTRANS_SERVER_KEY,
  });

  if (!isValidSignature) {
    throw new ApiError("Invalid webhook signature", 401, "INVALID_SIGNATURE");
  }

  const admin = createAdminClient();

  const { data: payment, error: payErr } = await admin
    .from("payments")
    .select(
      "id, order_id, user_id, product_id, amount_idr, currency, status, provider_transaction_id"
    )
    .eq("order_id", payload.order_id)
    .maybeSingle();

  if (payErr) throw new ApiError("Failed to load payment", 500, "DB_ERROR");
  if (!payment) throw new ApiError("Order not found", 404, "ORDER_NOT_FOUND");

  if (!matchesExactIdrAmount(payload.gross_amount, payment.amount_idr)) {
    throw new ApiError("Payment amount mismatch", 400, "AMOUNT_MISMATCH");
  }
  if (payload.currency && payload.currency.toUpperCase() !== payment.currency) {
    throw new ApiError("Payment currency mismatch", 400, "CURRENCY_MISMATCH");
  }

  // Include fraud_status so capture(challenge) -> capture(accept) is not dropped as duplicate.
  const eventKey = `${payload.order_id}:${payload.transaction_id ?? "none"}:${payload.transaction_status}:${payload.fraud_status ?? "none"}`;

  // Idempotency guard: duplicate webhook event keys are safely ignored.
  const { error: eventErr } = await admin.from("payment_webhook_events").insert({
    provider: "midtrans",
    event_key: eventKey,
    order_id: payload.order_id,
    transaction_status: payload.transaction_status,
    payload,
  });

  if (eventErr) {
    if (eventErr.code === "23505") {
      return { handled: true, duplicate: true };
    }
    throw new ApiError("Failed to record webhook event", 500, "DB_ERROR");
  }

  const currentStatus = payment.status as NormalizedPaymentStatus;
  const nextStatus = mapMidtransStatus(payload.transaction_status, payload.fraud_status);

  if (!canTransitionPaymentStatus(currentStatus, nextStatus)) {
    return { handled: true, duplicate: false, ignored: true, status: currentStatus };
  }

  const updateFields: Record<string, unknown> = { status: nextStatus };
  if (payload.transaction_id) {
    updateFields.provider_transaction_id = payload.transaction_id;
  } else if (payment.provider_transaction_id) {
    updateFields.provider_transaction_id = payment.provider_transaction_id;
  }
  if (nextStatus === "paid" && currentStatus !== "paid") {
    updateFields.paid_at = new Date().toISOString();
  }

  const { error: updErr } = await admin
    .from("payments")
    .update(updateFields)
    .eq("id", payment.id);

  if (updErr) throw new ApiError("Failed to update payment status", 500, "DB_ERROR");

  if (nextStatus === "paid" && currentStatus !== "paid") {
    const { data: product } = await admin
      .from("products")
      .select("access_duration_days")
      .eq("id", payment.product_id)
      .maybeSingle();

    await grantEntitlementsForProduct({
      userId: payment.user_id,
      productId: payment.product_id,
      durationDays: product?.access_duration_days ?? null,
      grantedBy: `payment:${payment.order_id}`,
    });
  } else if (
    (nextStatus === "refunded" || nextStatus === "chargeback") &&
    currentStatus !== nextStatus
  ) {
    await revokeEntitlementsForProduct({
      userId: payment.user_id,
      productId: payment.product_id,
    });
  }

  return { handled: true, duplicate: false, status: nextStatus };
}
