import test from "node:test";
import assert from "node:assert/strict";
import {
  activeAt,
  reviewLead,
  windowFor,
  filterHistory,
  reconcilePermissions,
  permissionEvent,
} from "../lib/domain/permissions.ts";
import {
  canReport,
  canManageCenterClassroom,
} from "../lib/domain/center-management.ts";
import type { Classroom } from "../lib/academy.ts";

test("coverage is half-open at the server boundary and requires valid dates", () => {
  const g = windowFor({ startsAt: 110, expiresAt: 130, reviewAt: 120 }, 100);
  assert.deepEqual(
    [109, 110, 129, 130, 131].map((t) => activeAt(g, t)),
    [false, true, true, false, false],
  );
  for (const input of [
    { startsAt: 130, expiresAt: 130 },
    { expiresAt: 90 },
    { expiresAt: "never" },
    { reviewAt: 130, expiresAt: 130 },
    { startsAt: 120, reviewAt: 110 },
    { reviewAt: NaN },
    { expiresAt: 160 },
  ]) {
    assert.throws(() => windowFor(input, 100, 150));
  }
  assert.equal(windowFor({}, 100, 150).expiresAt, 150);
});
test("a clock sweep records one reminder per cycle and never reactivates expired duties", () => {
  const grant = {
    id: "g",
    staffId: "a",
    accepted: true,
    scopes: ["attendance" as const],
    reviewAt: reviewLead + 20,
    expiresAt: 2 * reviewLead + 60,
  };
  const room = { id: "room", teachingGrants: [grant] } as Classroom;
  assert.equal(reconcilePermissions(room, 19), false);
  assert.equal(reconcilePermissions(room, 20), true);
  assert.equal(reconcilePermissions(room, 30), false);
  grant.reviewAt = reviewLead + 35;
  assert.equal(reconcilePermissions(room, 36), true);
  assert.equal(reconcilePermissions(room, 2 * reviewLead + 60), true);
  assert.equal(reconcilePermissions(room, 2 * reviewLead + 61), false);
  assert.equal(activeAt(grant, 40), false);
  assert.deepEqual(
    room.permissionHistory?.map((e) => e.outcome),
    ["Expired", "Due", "Due"],
  );
});
test("expired management stops center access and reporting even without a sweep", () => {
  const room = {
    centerManagement: {
      status: "active",
      centerId: "C",
      expiresAt: Date.now(),
    },
  } as Classroom;
  assert.equal(canReport(room, "C"), false);
  assert.equal(
    canManageCenterClassroom(room, { role: "center", id: "C" }),
    false,
  );
});
test("audit filters combine actor, record, date, reason and outcome without matching other fields", () => {
  const event = permissionEvent(
    "reviewer",
    "Class 7",
    "Duties",
    "Revoked",
    "Assignment ended",
    Date.UTC(2026, 0, 1),
  );
  const filters = {
    actor: "REVIEW",
    record: "7",
    date: "2026-01-01",
    reason: "ended",
    outcome: "Revoked",
  };
  assert.deepEqual(filterHistory([event], filters), [event]);
  for (const field of Object.keys(filters))
    assert.deepEqual(
      filterHistory([event], { ...filters, [field]: "different" }),
      [],
    );
});
