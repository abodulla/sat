import test from "node:test";
import assert from "node:assert/strict";
import { summarizeAdminActivity } from "../lib/domain/admin-activity.ts";
const account = {
  id: "target1",
  name: "Example Account",
  adminAudit: [
    {
      id: "b",
      at: "2026-11-12T12:00:00Z",
      actorId: "12345678abcdef",
      beforeRole: "student" as const,
      afterRole: "instructor" as const,
      changedFields: ["role" as const],
    },
    {
      id: "a",
      at: "2026-11-13T13:00:00Z",
      actorId: "12345678abcdef",
      beforeRole: "instructor" as const,
      afterRole: "admin" as const,
      changedFields: ["role" as const],
    },
  ],
};
test("permission activity is real, newest-first and restricted for non-primary admins", () => {
  const primary = summarizeAdminActivity([account], true);
  assert.deepEqual(
    primary.events.map((item) => item.id),
    ["a", "b"],
  );
  assert.equal(primary.events[0].targetName, "Example Account");
  assert.equal(primary.events[0].actorRef, "12345678");
  assert.equal(primary.scannedChangeCount, 2);
  const nonPrimary = summarizeAdminActivity([account], false);
  assert.deepEqual(
    nonPrimary.events.map((item) => item.id),
    ["b"],
  );
  assert.equal(nonPrimary.scannedChangeCount, 1);
});
test("empty or invalid activity never fabricates account events", () => {
  assert.deepEqual(summarizeAdminActivity([], true), {
    events: [],
    scannedChangeCount: 0,
  });
  assert.equal(
    summarizeAdminActivity(
      [
        {
          id: "bad",
          name: "Legacy",
          adminAudit: [
            {
              id: "bad",
              at: "invalid",
              actorId: "x",
              beforeRole: "student",
              afterRole: "instructor",
              changedFields: ["role"],
            },
          ],
        },
      ],
      true,
    ).events.length,
    0,
  );
});

import { accountEvent } from "../lib/domain/admin-activity.ts";
import { filterHistory } from "../lib/domain/permissions.ts";
test("two exact administrative reasons survive combined changes and match only their records", () => {
  const records = account.adminAudit.map((item, i) => ({
    ...item,
    reason: "Case 341-" + i,
    changedFields: ["name" as const, "role" as const],
  }));
  const events = records.map((item) => accountEvent(account.id, item));
  assert.equal(
    summarizeAdminActivity([{ ...account, adminAudit: records }], true)
      .events[0].reason,
    "Case 341-1",
  );
  assert.equal(
    filterHistory(events, {
      actor: "",
      record: "",
      date: "",
      reason: "CASE 341",
      outcome: "Approved",
    }).length,
    2,
  );
  assert.deepEqual(events[0], {
    action: "Display name updated · Role: student → instructor",
    outcome: "Approved",
    actor: "12345678abcd",
    reason: "Case 341-0",
    id: "b",
    at: Date.parse(records[0].at),
    record: "Account target1",
    detail: undefined,
  });
});
