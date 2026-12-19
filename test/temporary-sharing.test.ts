import test from "node:test";
import assert from "node:assert/strict";
import {
  guardianPermissions,
  guardianScopes,
  recordSharing,
  sharingHistory,
  validExpiry,
  type ConsentRecord,
} from "../lib/domain/consent-links.ts";

const start = 1_800_000_000_000;
const at = new Date(start).toISOString();
const approved: ConsentRecord = {
  actorId: "guardian-a",
  status: "approved",
  requestedAt: at,
  updatedAt: at,
  permissions: {
    scores: true,
    attendance: true,
    activity: true,
    calendar: true,
    assignments: true,
  },
};

for (const scope of guardianScopes) {
  test("only " + scope + " disappears at the exact deadline", () => {
    const grant = { ...approved, expires: { [scope]: start + 5 } };
    assert.deepEqual(
      guardianPermissions(grant, start + 4),
      approved.permissions,
    );
    assert.deepEqual(guardianPermissions(grant, start + 5), {
      ...approved.permissions,
      [scope]: false,
    });
    assert.deepEqual(
      guardianPermissions({ ...approved, actorId: "guardian-b" }, start + 6),
      approved.permissions,
    );
    assert.deepEqual(sharingHistory(grant, start + 4), []);
    assert.deepEqual(sharingHistory(grant, start + 5), [
      { at: start + 5, scope, action: "expired" },
    ]);
  });
}
test("editing a reminder after expiry cannot revive another permission", () => {
  const prior = {
    ...approved,
    expires: { calendar: start + 2, scores: start + 10 },
  };
  const next = recordSharing(
    prior,
    { ...prior, scoreReminder: start + 8 },
    { action: "reminder", at: start + 5 },
  );
  assert.equal(guardianPermissions(next, start + 6).calendar, false);
  assert.equal(next.scoreReminder, start + 8);
  const modified = recordSharing(
    next,
    { ...next },
    { action: "disabled", scope: "activity", at: start + 12 },
  );
  assert.equal(modified.scoreReminder, undefined);
  assert.equal(guardianPermissions(modified, start + 13).scores, false);
  assert.deepEqual(
    sharingHistory(modified, start + 15)
      .filter((e) => e.action === "expired")
      .map((e) => e.scope),
    ["calendar", "scores"],
  );
});
test("invalid deadlines cannot be interpreted as indefinite consent", () => {
  for (const value of [
    0,
    NaN,
    Infinity,
    -1,
    start,
    start + 0.5,
    null,
    "",
    {},
    8640000000000001,
  ]) {
    assert.equal(validExpiry(value, start), false);
    assert.equal(
      guardianPermissions(
        { ...approved, expires: { scores: value as number } },
        start,
      ).scores,
      false,
    );
  }
});
