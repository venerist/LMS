import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  canTransitionPaymentStatus,
  mapMidtransStatus,
  matchesExactIdrAmount,
  verifyMidtransSignature,
} from "../../src/modules/payments/midtrans";

test("verifyMidtransSignature accepts valid SHA-512 signature", () => {
  const orderId = "LH-ORDER-123";
  const statusCode = "200";
  const grossAmount = "99000.00";
  const serverKey = "SB-Mid-server-test-key";
  const signatureKey = createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest("hex");

  assert.equal(
    verifyMidtransSignature({ orderId, statusCode, grossAmount, signatureKey, serverKey }),
    true
  );
});

test("verifyMidtransSignature rejects forged signature", () => {
  assert.equal(
    verifyMidtransSignature({
      orderId: "LH-ORDER-123",
      statusCode: "200",
      grossAmount: "99000.00",
      signatureKey: "0".repeat(128),
      serverKey: "SB-Mid-server-test-key",
    }),
    false
  );
});

test("mapMidtransStatus maps settlement, challenge, expire, and refund correctly", () => {
  assert.equal(mapMidtransStatus("settlement"), "paid");
  assert.equal(mapMidtransStatus("capture", "accept"), "paid");
  assert.equal(mapMidtransStatus("capture", "challenge"), "pending");
  assert.equal(mapMidtransStatus("expire"), "expired");
  assert.equal(mapMidtransStatus("refund"), "refunded");
  assert.equal(mapMidtransStatus("deny"), "failed");
});

test("canTransitionPaymentStatus prevents out-of-order regressions", () => {
  assert.equal(canTransitionPaymentStatus("pending", "paid"), true);
  assert.equal(canTransitionPaymentStatus("paid", "pending"), false);
  assert.equal(canTransitionPaymentStatus("paid", "expired"), false);
  assert.equal(canTransitionPaymentStatus("paid", "refunded"), true);
  assert.equal(canTransitionPaymentStatus("refunded", "paid"), false);
  assert.equal(canTransitionPaymentStatus("chargeback", "paid"), false);
});

test("matchesExactIdrAmount accepts exact integers and rejects fractions", () => {
  assert.equal(matchesExactIdrAmount("99000", 99000), true);
  assert.equal(matchesExactIdrAmount("99000.00", 99000), true);
  assert.equal(matchesExactIdrAmount("99000.49", 99000), false);
  assert.equal(matchesExactIdrAmount("99001", 99000), false);
  assert.equal(matchesExactIdrAmount("-100", 100), false);
});
