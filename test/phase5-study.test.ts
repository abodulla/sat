import test from "node:test";
import assert from "node:assert/strict";
import type { PracticeRecord } from "../lib/domain/types.ts";
import { diagnosticHighlights, latestDiagnostic } from "../lib/domain/diagnostic.ts";
import { addsGeneratedStudyPlan, applyStudyPlan, proposeStudyPlan } from "../lib/domain/study-planning.ts";
import { emptyData } from "../lib/domain/workspace.ts";

const record: PracticeRecord = {
  id: "diagnostic-sample", date: "2026-12-10", section: "all", category: "All",
  kind: "diagnostic", correct: 3, total: 6, seconds: 180, answers: {}, questionIds: [],
  categoryStats: {
    Algebra: { correct: 0, total: 2 },
    "Advanced Math": { correct: 1, total: 2 },
    "Expression of Ideas": { correct: 2, total: 2 },
  },
};

test("diagnostic guidance uses only observed domains, including ties, perfect and incomplete samples", () => {
  const { fullMarks, review } = diagnosticHighlights(record);
  assert.equal(review?.category, "Algebra");
  assert.deepEqual(fullMarks.map(item => item.category), ["Expression of Ideas"]);
  assert.equal(latestDiagnostic([record, { ...record, kind: undefined, date: "2026-12-14" }]), record);
  assert.equal(diagnosticHighlights({ ...record, kind: undefined }).review, undefined);
  const perfect = { correct: 2, total: 2 };
  const highlights = diagnosticHighlights({ ...record, categoryStats: {
    Algebra: perfect, "Advanced Math": perfect, "Geometry & Trigonometry": { correct: 0, total: 0 },
  } });
  assert.equal(highlights.fullMarks.length, 2);
  assert.equal(highlights.review, undefined);
});

test("only new generated schedules use a planning allowance, preserving manual and completed work", () => {
  const before = { ...emptyData(), practices: [record] };
  const today = "2026-12-10";
  const proposal = proposeStudyPlan(before, [], today);
  const { tasks } = applyStudyPlan(before, proposal, [], today);
  assert.equal(tasks[0].category, "Algebra");
  assert.ok(addsGeneratedStudyPlan([], tasks));
  assert.equal(addsGeneratedStudyPlan(tasks, tasks), false);
  assert.equal(addsGeneratedStudyPlan(tasks, []), false);
  const task = tasks[0];
  assert.equal(addsGeneratedStudyPlan(tasks, [{ ...task, done: true }]), false);
  assert.equal(addsGeneratedStudyPlan([], [{ ...task, generatedPlan: undefined }]), false);
  assert.equal(addsGeneratedStudyPlan(tasks, [{ ...task, scheduledFor: "2026-12-24",
    generatedPlan: { ...task.generatedPlan!, userScheduled: true } }]), false);
  assert.ok(addsGeneratedStudyPlan(tasks, [{ ...task, category: "Advanced Math" }]));
  assert.ok(addsGeneratedStudyPlan(tasks, [{ ...task, id: "new-task" }]));
  assert.ok(addsGeneratedStudyPlan(tasks, [task, task]));
});
