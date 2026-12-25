import assert from "node:assert/strict";
import test from "node:test";
import type { Classroom } from "../lib/academy.ts";
import { parentAssignmentSummaries } from "../lib/domain/consent-summaries.ts";
import { buildGradebook, teachingOverview } from "../lib/domain/gradebook.ts";
import { teacherIntelligence } from "../lib/domain/teacher-intelligence.ts";

const now = new Date("2026-05-07T14:00:00Z");
const hours = (delta: number) =>
  new Date(now.getTime() + delta * 3600000).toISOString();

function fixture() {
  return {
    id: "class",
    name: "Math",
    members: [{ id: "a", name: "Amy" }],
    assignments: [
      {
        id: "quiz",
        title: "Rates",
        kind: "quiz",
        dueAt: hours(-3),
        extensions: { a: hours(24) },
        rules: {},
      },
    ],
    submissions: [],
  } as unknown as Classroom;
}

test("I02 counts only outstanding overdue activities and keeps late submissions separate", () => {
  const room = fixture();
  const summary = () => teachingOverview(room, now).get("quiz")!;
  assert.deepEqual(summary(), {
    members: ["a"],
    missing: 1,
    overdue: 0,
    submitted: 0,
    late: 0,
  });
  assert.equal(buildGradebook(room, {}, now)[0].status, "pending");
  assert.equal(
    parentAssignmentSummaries([room], "a", +now)[0].status,
    "pending",
  );

  room.members.push({ id: "b", name: "Ben" } as Classroom["members"][number]);
  assert.equal(summary().overdue, 1);
  assert.deepEqual(
    buildGradebook(room, { status: "overdue" }, now).map(
      (row) => row.studentId,
    ),
    ["b"],
  );
  room.submissions.push({
    id: "result",
    studentId: "b",
    assignmentId: "quiz",
    submittedAt: hours(-1),
    total: 3,
    correct: 0,
    review: [],
  } as unknown as Classroom["submissions"][number]);
  assert.deepEqual(summary(), {
    members: ["a", "b"],
    missing: 1,
    overdue: 0,
    submitted: 1,
    late: 1,
  });
  assert.equal(buildGradebook(room, { status: "late" }, now)[0].correct, 0);
  assert.equal(parentAssignmentSummaries([room], "b", +now)[0].status, "late");
});

test("I02 recomputes edited deadlines and respects drafts, decisions and targeting", () => {
  const room = fixture();
  const task = room.assignments[0];
  const verify = (state: string) => {
    const n = Number(state === "overdue");
    assert.equal(teachingOverview(room, now).get("quiz")!.overdue, n);
    assert.equal(teacherIntelligence(room, now).students[0].overdue, n);
    assert.equal(buildGradebook(room, {}, now)[0].status, state);
    assert.equal(parentAssignmentSummaries([room], "a", +now)[0].status, state);
  };
  task.extensions!.a = hours(-1);
  verify("overdue");
  task.rules = { active: { a: true } };
  verify("saved");
  task.rules.decisions = { a: "excused" };
  verify("excused");
  assert.deepEqual(teachingOverview(room, now).get("quiz")!.members, []);
  task.rules = { decisions: { a: "incomplete" } };
  verify("incomplete");
  task.rules = {};
  task.dueAt = hours(1);
  verify("pending");
  task.rules.recipients = ["another learner"];
  assert.equal(teachingOverview(room, now).get("quiz")!.missing, 0);
});
