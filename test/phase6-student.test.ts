import assert from "node:assert/strict";
import test from "node:test";
import {
  academicProgress,
  practiceEstimate,
} from "../lib/domain/academic-progress.ts";
import { studentAnalytics } from "../lib/domain/student-analytics.ts";
import { readReflections } from "../lib/domain/practice-reflection.ts";
import { classLearningReport } from "../lib/domain/class-learning-report.ts";
import {
  emptyData,
  parseImport,
  type PracticeRecord,
  type ReviewItem,
} from "../lib/core.ts";
import type { RoomDetail } from "../features/classrooms/types.ts";

const now = new Date("2026-12-23T18:00:00Z");
const answer = (id: string, selected = 0): ReviewItem => ({
  id,
  selected,
  category: "Algebra",
  section: "math",
  skill: "linear-one",
  options: ["yes", "no"],
  prompt: "Example",
  passage: "",
  explanation: "Reason",
  correct: 0,
  isCorrect: selected === 0,
});
function practice(
  id: string,
  date: string,
  review: ReviewItem[],
): PracticeRecord {
  return {
    id,
    date,
    section: "math",
    category: "Algebra",
    total: review.length,
    correct: review.filter((q) => q.isCorrect).length,
    seconds: 40,
    answers: Object.fromEntries(review.map((q) => [q.id, q.selected])),
    categoryStats: {},
    review,
    questionIds: review.map((q) => q.id),
  };
}
function inspect(records: PracticeRecord[], mastery = true) {
  const data = { ...emptyData(), practices: records };
  const sessions = studentAnalytics(data, "all", "all", now).sessions;
  return academicProgress(data, sessions, now, mastery);
}
test("S12 · estimates count eight first independent answers, excluding repeated, assisted and future work", () => {
  const rows = Array.from({ length: 8 }, (_, i) => answer("answer-" + i));
  const set = practice("first", "2026-12-22", rows);
  const data = [
    set,
    practice("repeat", "2026-12-23", [
      ...rows,
      { ...answer("assisted"), assisted: true },
    ]),
    practice("tomorrow", "2026-12-24", [answer("future")]),
    set,
  ];
  assert.equal(inspect(data).current.sessions, 2);
  assert.deepEqual(inspect(data).estimates[1], {
    section: "math",
    correct: 8,
    total: 8,
    interval: { low: 68, high: 100 },
  });
  assert.equal(practiceEstimate({ correct: 7, total: 7 }), null);
  const corrected = structuredClone(set);
  corrected.review![0] = answer(rows[0].id, 1);
  corrected.correct--;
  assert.equal(inspect([corrected, ...data]).estimates[1].correct, 7);
  assert.equal(inspect([corrected, ...data]).current.accuracy.correct, 16);
});
test("A06 · unknown confidence, skips and guesses are independent, invalid inputs rejected", () => {
  const row = practice("a", "2026-12-21", [
    answer("a", 1),
    answer("b"),
    { ...answer("c"), guessed: true },
    answer("d", -1),
    answer("e"),
  ]);
  row.reflections = {
    a: { confidence: "high" },
    b: { confidence: "low" },
    c: { confidence: "medium" },
    d: { confidence: "low" },
  };
  const result = inspect(
    parseImport({ ...emptyData(), practices: [row] }).practices,
  );
  assert.equal(result.current.attempts, 4);
  assert.equal(result.current.accuracy.total, 5);
  assert.deepEqual(result.groups, {
    high: { correct: 0, total: 1 },
    low: { correct: 1, total: 1 },
    medium: { correct: 1, total: 1 },
    unknown: { correct: 1, total: 1 },
  });
  assert.equal(result.guessed.total, 1);
  assert.deepEqual(result.highMisses, result.lowSuccesses);
  assert.equal(result.highMisses.length, 1);
  assert.throws(() =>
    readReflections({ a: { confidence: "unverified" } }, ["a"]),
  );
});
test("A14 · elapsed weeks, different skills, no penalty for missing evidence and restricted mastery", () => {
  const empty = inspect([], false);
  assert.equal(empty.current.mastery, null);
  assert.equal(empty.current.accuracy.total, 0);
  assert.equal(empty.focus, undefined);
  const current = practice("this", "2026-12-21", [answer("f", 1), answer("g")]);
  const previous = practice("last", "2026-12-14", [
    answer("c", 1),
    answer("d", 1),
  ]);
  const late = practice("late", "2026-12-16T18:00:01Z", [answer("e")]);
  const result = inspect([late, current, previous]);
  assert.equal(result.previous.sessions, 1);
  assert.equal(result.matches[0].change, 50);
  assert.equal(result.focus?.skill, "linear-one");
  assert.equal(result.current.mastery?.total, 1);
  previous.review?.forEach((r) => (r.skill = "linear-two"));
  assert.deepEqual(inspect([current, previous]).matches, []);
});
test("I15 · current roster, distinct denominators, latest submissions, incomplete and unreleased work", () => {
  const members = ["s1", "s2", "s3"].map((id) => ({
    id,
    name: id,
    joinedAt: "2026-11-10",
  }));
  const a = {
    id: "a",
    title: "A",
    count: 2,
    rules: { active: { s2: true } },
    dueAt: null,
  };
  const b = {
    id: "b",
    title: "B",
    count: 1,
    dueAt: null,
    rules: { recipients: ["s1", "s2"], decisions: { s2: "incomplete" } },
  };
  const attempt = (
    studentId: string,
    id = "x",
    submittedAt = "2026-12-18",
  ) => ({
    id,
    studentId,
    assignmentId: "a",
    correct: 1,
    total: 2,
    submittedAt,
    review: [answer("a"), answer("b", 1)],
  });
  const follow = {
    ...attempt("s1", "follow", "2026-12-19"),
    assignmentId: "b",
    total: 1,
    review: [answer("c")],
  };
  const room = {
    role: "teacher",
    members,
    assignments: [a, b, { ...b, id: "hidden", withholdSolutions: true }],
    submissions: [
      attempt("s1"),
      attempt("s1", "old", "2026-12-15"),
      attempt("left"),
      attempt("s3", "before", "2026-11-09"),
      follow,
      { ...follow, studentId: "s2" },
      { ...follow, id: "later", assignmentId: "hidden" },
      { ...follow, assignmentId: "removed" },
    ],
  } as unknown as RoomDetail;
  const report = classLearningReport(room, now.getTime());
  assert.deepEqual(
    [report.completed, report.assigned, report.incomplete, report.withheld],
    [3, 7, 1, 1],
  );
  assert.deepEqual([report.participants, report.population], [2, 3]);
  assert.deepEqual(report.accuracy, { correct: 2, total: 3 });
  assert.deepEqual(report.sections.math, report.accuracy);
  assert.deepEqual(
    report.attempts.map((s) => s.id),
    ["x", "follow"],
  );
  assert.deepEqual(report.comparisons[0].initial, { correct: 1, total: 2 });
  assert.deepEqual(report.comparisons[0].followUp, { correct: 1, total: 1 });
  assert.throws(() => classLearningReport({ ...room, role: "student" }));
});
