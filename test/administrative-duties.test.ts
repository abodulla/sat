import test from "node:test";
import assert from "node:assert/strict";
import {
  authority,
  reviewCoverage,
  scopesFor,
  sweep,
  type Grant,
  type Register,
} from "../lib/domain/administrative-duties.ts";
import { reviewLead, reconcilePermissions } from "../lib/domain/permissions.ts";
import type { Classroom } from "../lib/academy.ts";
const day = 86400000;
function fixture() {
  const g: Grant = {
    id: "a",
    staffId: "delegate",
    recipient: "A",
    reason: "Case cover",
    scopes: ["reports", "triage"],
    startsAt: day,
    reviewAt: 9 * day,
    expiresAt: 30 * day,
  };
  const book: Register = { grants: [g], priorities: {}, events: [] };
  return { g, book };
}
const delegate = { role: "instructor", id: "delegate" };
test("coverage requires a confirmed matching grant, scope, actor and half-open time window", () => {
  const { g, book } = fixture();
  for (const scopes of [
    ["admin"],
    [],
    ["reports", "reports"],
    ["triage", "export"],
  ])
    assert.throws(() => scopesFor(scopes));
  g.previewUntil = day + 100;
  assert.equal(authority(book, delegate, "reports", day), undefined);
  delete g.previewUntil;
  assert.deepEqual(
    [day - 1, day, g.expiresAt - 1, g.expiresAt, g.expiresAt + 1].map((t) =>
      authority(book, delegate, "reports", t),
    ),
    [undefined, "a", "a", undefined, undefined],
  );
  assert.equal(
    authority(book, { ...delegate, role: "student" }, "reports", day),
    undefined,
  );
  assert.equal(
    authority(book, { ...delegate, id: "other" }, "reports", day),
    undefined,
  );
  assert.equal(authority(book, delegate, "reports", day, "other"), undefined);
  assert.equal(
    authority(book, { role: "admin", id: "a" }, "reports", g.expiresAt),
    "admin",
  );
});
test("administrative review boundaries, new cycles and stale decisions never increase authority", () => {
  const { g, book } = fixture();
  assert.equal(reviewLead, 7 * day);
  for (const now of [day - 1, day, 2 * day - 1])
    assert.equal(sweep(book, now), false);
  assert.equal(sweep(book, 2 * day), true);
  for (const now of [2 * day + 1, 9 * day - 1, 9 * day, 9 * day + 1])
    assert.equal(sweep(book, now), false);
  const retain = {
    decision: "retain",
    reason: "Responsibilities confirmed",
    expectedReview: 9 * day,
    reviewAt: 19 * day,
  };
  reviewCoverage(book, g, "admin", retain, 10 * day);
  assert.throws(() => reviewCoverage(book, g, "admin", retain, 10 * day));
  assert.equal(sweep(book, 12 * day - 1), false);
  assert.equal(sweep(book, 12 * day), true);
  const modify = {
    decision: "modify",
    reason: "Change in duties",
    expectedReview: g.reviewAt,
    reviewVersion: g.reviewVersion,
    scopes: ["triage"],
  };
  assert.throws(() =>
    reviewCoverage(
      book,
      g,
      "admin",
      { ...modify, expiresAt: g.expiresAt + 1 },
      14 * day,
    ),
  );
  reviewCoverage(book, g, "admin", modify, 14 * day);
  assert.equal(authority(book, delegate, "reports", 14 * day), undefined);
  assert.equal(authority(book, delegate, "triage", 14 * day), "a");
  assert.equal(sweep(book, g.expiresAt), true);
  assert.equal(sweep(book, g.expiresAt + 1), false);
  assert.throws(() => reviewCoverage(book, g, "admin", retain, g.expiresAt));
  assert.deepEqual(
    book.events.map((e) => e.outcome),
    ["Expired", "Modified", "Due", "Retained", "Due"],
  );
});
test("teaching, center management and staff remind once at activation or seven days before review", () => {
  const { g } = fixture();
  const room = {
    id: "r",
    teachingGrants: [{ ...g, accepted: true }],
    centerStaff: [{ ...g, id: "b", accepted: false }],
    centerManagement: {
      ...g,
      revision: "c",
      status: "active",
      startsAt: 4 * day,
    },
  } as unknown as Classroom;
  for (const time of [day - 1, day, 2 * day - 1])
    assert.equal(reconcilePermissions(room, time), false);
  assert.equal(reconcilePermissions(room, 2 * day), true);
  assert.equal(room.permissionHistory?.length, 1);
  room.centerStaff![0].accepted = true;
  assert.equal(reconcilePermissions(room, 3 * day), true);
  assert.equal(reconcilePermissions(room, 4 * day), true);
  for (const time of [4 * day, 9 * day - 1, 9 * day, 9 * day + 1])
    assert.equal(reconcilePermissions(room, time), false);
  assert.deepEqual(
    room.permissionHistory?.map((e) => e.at),
    [4 * day, 3 * day, 2 * day],
  );
  assert.equal(reconcilePermissions(room, g.expiresAt), true);
  assert.equal(reconcilePermissions(room, g.expiresAt + 1), false);
  assert.equal(room.permissionHistory?.length, 6);
});
