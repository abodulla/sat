import assert from "node:assert/strict";
import test from "node:test";
import { caseActions, dailyBriefing } from "../lib/domain/admin-briefing.ts";
import type { Cases } from "../lib/domain/cases.ts";
import { learningTotals } from "../lib/domain/learning-analytics.ts";
import { delayMs, type AcademicRoom } from "../lib/domain/teaching-evidence.ts";

test("AD01 X01 deduplicate open records, prioritize overdue duties and strip private descriptions", () => {
  const data: Cases = [
    {
      id: "incident",
      owner: "learner",
      summary: "private description",
      createdAt: "2026-06-01",
      revision: 1,
      kind: "incident",
      status: "open",
      history: [],
    },
  ];
  const [row] = caseActions(
    [
      ...data,
      { ...data[0], id: "closed", status: "closed" },
      { ...data[0], id: "self", owner: "actor" },
    ],
    "actor",
    new Map(),
  );
  const report = dailyBriefing([row, row, { ...row, id: "duty", due: 1 }], 2);
  assert.deepEqual(
    report.items.map((r) => r.id),
    ["duty", "case:incident"],
  );
  assert.equal(JSON.stringify(report).includes("private"), false);
  const assigned = caseActions(
    [{ ...data[0], assigned: "actor", status: "assigned" }],
    "actor",
    new Map(),
  );
  assert.equal(assigned[0].action, "Respond to case");
  assert.equal(assigned[0].owner, "You");
  assert.deepEqual(
    caseActions([{ ...data[0], status: "closed" }], "actor", new Map()),
    [],
  );
});

const day = 86400000,
  now = day * 20;
const date = (n: number) => new Date(n).toISOString();
function evidence(n = 3, at = now - 4 * day) {
  const ids = Array.from({ length: n }, (_, i) => "private-id-" + i);
  const item = {
    id: "source",
    section: "math",
    options: ["1", "2", "3", "4"],
    category: "Algebra",
    skill: "linear-one",
    selected: 0,
    correct: 1,
    isCorrect: false,
  };
  const room = {
    id: "room",
    members: ids.map((id) => ({ id, joinedAt: date(0) })),
    assignments: [
      {
        id: "task",
        kind: "assignment",
        questionIds: ["source"],
        customQuestions: [],
        createdAt: date(1),
      },
    ],
    submissions: ids.map((studentId) => ({
      id: studentId,
      assignmentId: "task",
      studentId,
      startedAt: date(at - 1),
      submittedAt: date(at),
      review: [item],
      correct: 0,
      total: 1,
    })),
    teachingEvidence: {
      lessons: ids.map((learner) => ({
        learner,
        submission: learner,
        completed: at + 1,
        level: "standard",
        skill: "linear-one",
        checks: [at + 2, at + delayMs + 3].map((issued, i) => ({
          id: "new" + i,
          issued,
          answer: {
            at: issued + 1,
            item: { ...item, id: "new" + i, isCorrect: true },
          },
        })),
      })),
    },
  } as unknown as AcademicRoom;
  return {
    room,
    starts: new Map<string, string>(),
    reviews: new Map(ids.map((id) => [id, at + 1])),
  };
}
test("AD13 stable learner identity across cohorts, distinct attempts and independent delayed evidence", () => {
  const totals = learningTotals(now, 7, "all");
  const one = evidence();
  totals.include(one);
  totals.include(one);
  const two = evidence();
  two.room.id = "second";
  two.room.assignments[0].kind = "quiz";
  for (const s of two.room.submissions) {
    s.correct = 1;
    s.review = [{ ...s.review[0], isCorrect: true }];
  }
  totals.include(two);
  const { current, previous } = totals.report();
  assert.deepEqual(
    [
      current.eligible,
      current.started,
      current.completed,
      current.reviewed,
      current.returned,
      current.mastered,
      current.correct,
      current.total,
    ],
    [3, 3, 3, 3, 3, 3, 3, 6],
  );
  assert.equal(previous.completed, 0);
  assert.equal(JSON.stringify(current).includes("private-id"), false);
  const cohort = learningTotals(now, 7, "assessment");
  cohort.include(one);
  assert.equal(cohort.report().current.eligible, 0);
  cohort.include(two);
  assert.equal(cohort.report().current.total, 3);
});
test("AD13 privacy, missing historical review events, unreleased results, prior window and no evidence", () => {
  const empty = learningTotals(now, 7, "all");
  assert.equal(empty.report().current.eligible, 0);
  empty.include(evidence(2));
  assert.equal(empty.report().current.eligible, null);
  assert.equal(empty.report().current.correct, null);
  const previous = learningTotals(now, 7, "all");
  const cohort = evidence(3, now - 9 * day);
  cohort.reviews.clear();
  previous.include(cohort);
  assert.equal(previous.report().previous.completed, 3);
  assert.equal(previous.report().previous.reviewed, 0);
  assert.equal(previous.report().current.completed, 0);
  const held = learningTotals(now, 7, "all");
  const sample = evidence();
  sample.room.assignments[0].withholdSolutions = true;
  held.include(sample);
  assert.equal(held.report().current.started, 3);
  assert.equal(held.report().current.completed, 0);
  assert.equal(held.report().current.mastered, 0);
});
