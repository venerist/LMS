import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedOrigin } from "../../src/lib/security/origin";
import {
  checkRateLimit,
  resetRateLimitBucketsForTest,
} from "../../src/lib/security/rate-limit";

test("isAllowedOrigin accepts exact matching origin and rejects mismatches", () => {
  assert.equal(
    isAllowedOrigin("https://app.example.com", "https://app.example.com/callback"),
    true
  );
  assert.equal(
    isAllowedOrigin("https://evil.example.com", "https://app.example.com"),
    false
  );
  assert.equal(isAllowedOrigin(null, "https://app.example.com"), false);
  assert.equal(
    isAllowedOrigin(null, "https://app.example.com", { allowMissingOrigin: true }),
    true
  );
});

test("checkRateLimit enforces sliding window limits", () => {
  resetRateLimitBucketsForTest();
  const key = "user-1:submit";

  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, nowMs: 100 }).allowed, true);
  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, nowMs: 200 }).allowed, true);
  const blocked = checkRateLimit({ key, limit: 2, windowMs: 1000, nowMs: 300 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // After window expires, requests are allowed again.
  const allowedAfter = checkRateLimit({ key, limit: 2, windowMs: 1000, nowMs: 1200 });
  assert.equal(allowedAfter.allowed, true);
});
