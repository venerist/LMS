import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../../src/lib/errors/api-error";
import { assertAdminRole } from "../../src/lib/security/guards";

test("admin role guard rejects students with 403", () => {
  assert.throws(() => assertAdminRole("student"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 403);
    assert.equal(error.code, "FORBIDDEN");
    return true;
  });
});

test("admin role guard accepts admins", () => {
  assert.doesNotThrow(() => assertAdminRole("admin"));
});
