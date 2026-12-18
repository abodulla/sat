import test from "node:test";
import assert from "node:assert/strict";
import { familyReminders } from "../lib/domain/family-reminders.ts";

test("family reminders use only open tasks and independently shared deadlines in this UTC week", () => {
  const now = Date.parse("2026-12-30T12:00:00Z");
  const days = [
    { day: "2026-12-30", scheduled: 3, completed: 1 },
    { day: "2026-12-31", scheduled: 2, completed: 2 },
    { day: "2027-01-06", scheduled: 1, completed: 0 },
  ];
  const base = {
    roomId: "room",
    assignmentId: "id",
    title: "Read",
    status: "pending" as const,
    dueAt: "2027-01-05T23:59:59Z",
  };
  const items = [
    base,
    { ...base, dueAt: "2027-01-06T00:00:00Z" },
    { ...base, status: "submitted" as const },
    { ...base, dueAt: null },
    { ...base, dueAt: "2026-12-30T09:00:00Z" },
  ];
  assert.deepEqual(familyReminders(days, undefined, now), {
    tasks: [{ day: "2026-12-30", remaining: 2 }],
    deadlines: [],
  });
  assert.deepEqual(familyReminders(undefined, items, now), {
    tasks: [],
    deadlines: [{ id: "room:id", title: "Read", dueAt: base.dueAt }],
  });
  assert.deepEqual(familyReminders(undefined, undefined, now), {
    tasks: [],
    deadlines: [],
  });
});
