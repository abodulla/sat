import { test } from "node:test";
import assert from "node:assert/strict";
import type { Classroom } from "../lib/academy.ts";
import {
  centerPerformance,
  centerReportCsv,
  centerRoomSummary,
} from "../lib/domain/consent-summaries.ts";
import { validateLearnerSlot } from "../lib/domain/lesson-actions.ts";

function cohort() {
  const at = "2026-05-10T12:00:00Z";
  const members = ["a", "b", "c", "d"].map((id) => ({
    id,
    name: "Private " + id,
    centerConsent: { centerId: "site", version: 1, acknowledgedAt: at },
  }));
  return {
    id: "class",
    name: "Reading",
    members,
    centerManagement: {
      centerId: "site",
      status: "active",
      scopes: ["reporting"],
    },
    assignments: [
      { id: "quiz", title: "Practice", dueAt: at },
      { id: "held", title: "Private", withholdSolutions: true },
    ],
    submissions: members.slice(0, 3).flatMap(({ id }) =>
      ["quiz", "held"].map((assignmentId) => ({
        id: id + assignmentId,
        assignmentId,
        studentId: id,
        submittedAt: at,
        correct: 0,
        total: 1,
      })),
    ),
  } as unknown as Classroom;
}

test("center performance uses released current points once and suppresses small cohorts before rollup", () => {
  const r = cohort();
  const read = () => centerRoomSummary(r, "Instructor");
  const baseline = read();
  assert.deepEqual(baseline.performance, {
    graded: 3,
    ungraded: 1,
    earned: 0,
    possible: 3,
    accuracy: 0,
  });
  r.submissions[0].correct = 1;
  const display = read();
  assert.equal(display.performance?.accuracy, 33);
  assert.equal(read().submissions, baseline.submissions);
  assert.deepEqual(read(), display);
  assert.match(centerReportCsv([display]), /"3","1","1","3","33"/);
  r.submissions.push({
    ...r.submissions[0],
    id: "retake",
    submittedAt: "2026-05-11T00:00:00Z",
    correct: 0,
    total: 5,
  });
  assert.equal(read().performance?.accuracy, 0);
  assert.equal(read().submissions, baseline.submissions);
  assert.equal(centerPerformance([display, read()])?.accuracy, 10);
  delete r.members[1].centerConsent;
  assert.equal(read().performance, null);
  assert.deepEqual(centerPerformance([display, read()]), display.performance);
  assert.doesNotMatch(centerReportCsv([read()]), /Private|quiz|retake|33/);
});

test("center performance honors assignment recipients, excusal, ungraded and grant loss", () => {
  const r = cohort();
  const read = () => centerRoomSummary(r, "Teacher").performance;
  const a = r.assignments[0];
  a.rules = { recipients: ["a", "b"] } as NonNullable<typeof a.rules>;
  assert.equal(read(), null);
  delete a.rules.recipients;
  a.rules.decisions = { d: "excused" };
  assert.equal(read()?.ungraded, 0);
  a.rules.decisions = { c: "ungraded" };
  assert.equal(read(), null);
  delete a.rules;
  r.centerManagement!.scopes = ["schedule"];
  assert.equal(read(), null);
});

test("group transfer respects exams, enrolled rooms, adjacent times and the group being replaced", () => {
  const r = cohort(),
    peer = cohort(),
    start = Date.parse("2030-04-01T10:00:00Z"),
    end = start + 3600000;
  peer.id = "second";
  const group = {
    id: "g",
    members: ["a"],
    slot: new Date(start).toISOString(),
  };
  r.book = { groups: [group] } as unknown as Classroom["book"];
  const check = () => validateLearnerSlot(r, "a", start, end, [peer], []);
  assert.doesNotThrow(check);
  peer.book = structuredClone(r.book);
  assert.throws(check, /unavailable/);
  peer.members = [];
  assert.doesNotThrow(check);
  assert.throws(
    () =>
      validateLearnerSlot(
        r,
        "a",
        start,
        end,
        [],
        [{ start: start - 1, end: start + 1 }],
      ),
    /unavailable/,
  );
  assert.doesNotThrow(() =>
    validateLearnerSlot(r, "a", start, end, [], [{ start: end, end: end + 1 }]),
  );
});
