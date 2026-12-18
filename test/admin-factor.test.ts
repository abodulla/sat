import test from "node:test";
import assert from "node:assert/strict";
import { adminFactor, matchingStep } from "../lib/server/auth/admin-factor.ts";

test("hosted admin sessions require explicit independent enrollment and a current grant", () => {
  assert.equal(adminFactor("a", undefined, {}), null);
  for (const env of [
    { VERCEL: "1" },
    { SAT_STAGING: "1" },
    { SAT_ADMIN_TOTP_KEYS: "broken" },
    { SAT_ADMIN_TOTP_KEYS: '{"a":"bad"}' },
  ]) {
    assert.equal(adminFactor("a", undefined, env), false);
  }
  // Published RFC 6238 SHA-1 test vector
  const env = {
    SAT_ADMIN_TOTP_KEYS: JSON.stringify({
      a: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ",
    }),
  };
  const factor = adminFactor("a", "first", env);
  const next = adminFactor("a", "second", env);
  assert.ok(factor && next);
  assert.notEqual(factor.binding, next.binding);
  assert.equal(adminFactor("b", undefined, env), false);
  assert.equal(matchingStep(factor.key, "287082", 59000), 1);
  assert.equal(matchingStep(factor.key, "287082", 90000), null);
  assert.equal(matchingStep(factor.key, "081804", 1111111109000), 37037036);
  for (const bad of ["28708", 287082, " 287082", "287081", null])
    assert.equal(matchingStep(factor.key, bad, 59000), null);
});
