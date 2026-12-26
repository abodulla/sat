import test from "node:test";
import assert from "node:assert/strict";
import type { Classroom, ClassroomSubmission } from "../lib/academy.ts";
import type { ReviewItem } from "../lib/domain/types.ts";
import {
  delayMs,
  optionCounts,
  outcome,
  releasedWork,
  reteaching,
  type Lesson,
  type Check,
} from "../lib/domain/teaching-evidence.ts";
import { questionVersion } from "../lib/server/academic-version.ts";

const item: ReviewItem = {
  id: "original",
  section: "math",
  skill: "linear-one",
  category: "Algebra",
  passage: "",
  prompt: "x + 1 = 2",
  options: ["0", "1", "2", "3"],
  correct: 1,
  selected: 0,
  isCorrect: false,
  explanation: "Subtract one.",
};
const source = (studentId: string, answer: Partial<ReviewItem> = {}) =>
  ({
    id: "attempt-" + studentId,
    assignmentId: "assignment",
    submittedAt: new Date(1000).toISOString(),
    studentId,
    total: 1,
    correct: Number(!!answer.isCorrect),
    review: [{ ...item, ...answer }],
  }) as ClassroomSubmission;
const lesson = (checks: Check[], learner = "a"): Lesson => ({
  id: "l",
  learner,
  submission: "attempt-" + learner,
  version: questionVersion(item),
  skill: "linear-one",
  assigned: 1800,
  completed: 2000,
  level: "standard",
  instruction: "Try isolating x on one side.",
  checks,
});
const check = (
  id: string,
  issued: number,
  patch: Partial<ReviewItem> = {},
): Check => ({
  id,
  issued,
  answer: {
    at: issued + 1,
    item: { ...item, id, isCorrect: true, selected: 1, ...patch },
  },
});
const later = 3001 + delayMs;

test("I16: a late answer to an early draw, previous exposure, assistance, guesses and a different skill cannot verify a lesson", () => {
  const early = check("early", 2999);
  early.answer!.at = later + 1;
  const checks = [
    check("original", 2200),
    check("first", 3000),
    early,
    check("first", later),
    check("help", later, { assisted: true }),
    check("guess", later, { guessed: true }),
    check("different", later, { skill: "linear-two" }),
  ];
  assert.equal(outcome(lesson(checks), source("a")).verified, false);
  const complete = lesson([...checks, check("fresh", later)]);
  assert.equal(outcome(complete, source("a")).verified, true);
  complete.level = "advanced";
  assert.equal(outcome(complete, source("a")).verified, false);
  complete.checks.push(check("four", later + 10), check("five", later + 20));
  assert.equal(outcome(complete, source("a")).verified, true);
});

test("T03: one latest answer per learner and version, held work, a re-enrollment and small cohorts suppressed", () => {
  const submissions = [
    source("a"),
    source("b"),
    source("c", { selected: -1 }),
    source("d", { prompt: "Revised wording" }),
    source("gone"),
    source("rejoined"),
  ];
  const room = {
    members: ["a", "b", "c", "d", "rejoined"].map((id) => ({
      id,
      joinedAt: new Date(id === "rejoined" ? 1500 : 100).toISOString(),
    })),
    assignments: [{ id: "assignment", withholdSolutions: true }],
    submissions: [...submissions, ...submissions],
  } as Classroom;
  assert.equal(releasedWork(room).length, 0);
  room.assignments[0].withholdSolutions = false;
  const work = releasedWork(room);
  assert.equal(work.length, 4);
  const options = optionCounts(work, questionVersion);
  assert.equal(options.length, 1);
  const [r] = options;
  assert.deepEqual([r.total, r.incorrect, r.correct, r.skipped], [3, 2, 0, 1]);
  assert.equal(r.counts[0].frequent, true);
  const numbers = optionCounts(
    ["1", "", "2"].map((numericResponse, i) =>
      source(String(i), {
        numericResponse,
        answerType: "numeric",
        numericAnswer: "2",
        isCorrect: i === 2,
      }),
    ),
    questionVersion,
  )[0];
  assert.deepEqual(numbers.counts, []);
  assert.deepEqual(
    [numbers.correct, numbers.incorrect, numbers.skipped],
    [1, 1, 1],
  );
});

test("T16: exclude unpaired and assisted evidence, count each learner once, recalculate on correction", () => {
  const pair = (id: string, checks: Check[]) => ({
    lesson: lesson(checks, id),
    source: source(id),
  });
  const paired = pair("a", [check("first", 3000), check("next", later)]);
  const rows = [
    paired,
    paired,
    pair("b", [check("first", 3000), check("next", later, { assisted: true })]),
    pair("c", []),
  ];
  delete rows[3].lesson.completed;
  const [report] = reteaching(rows);
  assert.deepEqual(
    [
      report.eligible,
      report.participating,
      report.matched,
      report.missing,
      report.before,
      report.after,
    ],
    [3, 2, 1, 2, 0, 1],
  );
  paired.source.review[0].isCorrect = true;
  assert.equal(reteaching(rows)[0].before, 1);
  assert.equal(reteaching(rows.slice(2))[0].before, null);
});
