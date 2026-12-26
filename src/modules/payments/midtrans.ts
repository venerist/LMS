import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Verifies Midtrans webhook signature_key:
 * SHA512(order_id + status_code + gross_amount + server_key)
 * Uses constant-time comparison to prevent timing side-channels.
 */
export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmount: string;
  signatureKey: string;
  serverKey: string;
}): boolean {
  if (
    !params.orderId ||
    !params.statusCode ||
    !params.grossAmount ||
    !params.signatureKey ||
    !params.serverKey
  ) {
    return false;
  }

  const raw = `${params.orderId}${params.statusCode}${params.grossAmount}${params.serverKey}`;
  const expectedHex = createHash("sha512").update(raw).digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(params.signatureKey.toLowerCase(), "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export type NormalizedPaymentStatus =
  | "pending"
  | "paid"
  | "failed"
  | "expired"
  | "refunded"
  | "chargeback";

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string
): NormalizedPaymentStatus {
  switch (transactionStatus) {
    case "capture":
      return fraudStatus === "challenge" ? "pending" : "paid";
    case "settlement":
      return "paid";
    case "pending":
      return "pending";
    case "expire":
      return "expired";
    case "refund":
    case "partial_refund":
      return "refunded";
    case "chargeback":
    case "partial_chargeback":
      return "chargeback";
    case "cancel":
    case "deny":
    case "failure":
    default:
      return "failed";
  }
}

/**
 * Prevents out-of-order webhooks from regressing finalized payment states
 * (e.g., delayed "pending" or "expire" overwriting "paid", or "paid" overwriting "refunded").
 */
export function canTransitionPaymentStatus(
  current: NormalizedPaymentStatus,
  next: NormalizedPaymentStatus
): boolean {
  if (current === next) return true;
  switch (current) {
    case "pending":
      return true;
    case "paid":
      return next === "refunded" || next === "chargeback";
    case "failed":
    case "expired":
      // Late settlement after bank delay may still transition to paid only after manual/verified webhook.
      return next === "paid";
    case "refunded":
    case "chargeback":
      return false;
  }
}

/**
 * Strict integer-IDR amount matcher (accepts "99000" or "99000.00", rejects "99000.49").
 */
export function matchesExactIdrAmount(grossAmount: string, expectedAmountIdr: number): boolean {
  if (!/^\d+(?:\.0{1,2})?$/.test(grossAmount.trim())) {
    return false;
  }
  const integerPart = grossAmount.trim().split(".")[0];
  const parsed = Number(integerPart);
  return Number.isSafeInteger(parsed) && parsed === expectedAmountIdr;
}
