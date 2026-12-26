import test from "node:test";
import assert from "node:assert/strict";
import {
  canTransitionAttemptStatus,
  getRemainingSeconds,
  isAttemptExpired,
} from "../../src/modules/exams/timer";

test("getRemainingSeconds calculates remaining time from server timestamps", () => {
  const remaining = getRemainingSeconds(
    "2026-12-27T01:10:00.000Z",
    "2026-12-27T01:05:30.000Z"
  );
  assert.equal(remaining, 270);
  assert.equal(
    isAttemptExpired("2026-12-27T01:10:00.000Z", "2026-12-27T01:05:30.000Z"),
    false
  );
});

test("getRemainingSeconds clamps expired attempts to zero", () => {
  const remaining = getRemainingSeconds(
    "2026-12-27T01:00:00.000Z",
    "2026-12-27T01:05:00.000Z"
  );
  assert.equal(remaining, 0);
  assert.equal(
    isAttemptExpired("2026-12-27T01:00:00.000Z", "2026-12-27T01:05:00.000Z"),
    true
  );
});

test("canTransitionAttemptStatus allows only valid transitions", () => {
  assert.equal(canTransitionAttemptStatus("in_progress", "submitted"), true);
  assert.equal(canTransitionAttemptStatus("in_progress", "expired"), true);
  assert.equal(canTransitionAttemptStatus("submitted", "submitted"), true);
  assert.equal(canTransitionAttemptStatus("submitted", "in_progress"), false);
  assert.equal(canTransitionAttemptStatus("expired", "in_progress"), false);
});
