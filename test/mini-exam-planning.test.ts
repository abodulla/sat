import assert from "node:assert/strict";
import test from "node:test";
import { planMiniExams, skillPerformance } from "../lib/domain/mini-exams.ts";
import { filteredExamReview } from "../lib/domain/exam-insights.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";

function answer(id: string, correct = false, text = false): ReviewItem {
  return {
    id,
    category: "Craft & Structure",
    section: "rw",
    skill: text ? "text-structure-purpose" : "words-context",
    passage: "",
    prompt: id,
    options: ["a", "b", "c", "d"],
    selected: correct ? 0 : 1,
    correct: 0,
    explanation: "a",
    isCorrect: correct,
  };
}

function session(review: ReviewItem[], date = "2027-01-01"): PracticeRecord {
  return {
    id: date,
    date,
    review,
    section: "rw",
    category: "Craft & Structure",
    questionIds: review.map((item) => item.id),
    correct: review.filter((q) => q.isCorrect).length,
    total: review.length,
    categoryStats: {},
    answers: {},
    seconds: 60,
  };
}

const bank = Array.from({ length: 12 }, (_, i) => ({
  id: "choice-" + i,
  section: "rw" as const,
  category: "Craft & Structure" as const,
  skill:
    i < 6 ? ("words-context" as const) : ("text-structure-purpose" as const),
}));
const empty = new Set<string>();

test("Mini exams need current, graded skill evidence and a full eligible set", () => {
  const miss = session([answer("first")]);
  const learned = session(
    Array.from({ length: 8 }, (_, i) => answer("ok" + i, true)),
    "2027-01-02",
  );
  for (const practices of [
    [],
    [learned],
    [miss, learned],
    [{ ...miss, review: undefined }],
  ]) {
    assert.deepEqual(planMiniExams({ practices }, bank, empty, empty), []);
  }
  assert.deepEqual(
    planMiniExams({ practices: [miss] }, bank.slice(0, 4), empty, empty),
    [],
  );
  const plan = planMiniExams({ practices: [miss] }, bank, empty, empty);
  assert.deepEqual(
    plan.map((row) => row.preview),
    [
      {
        section: "rw",
        skills: [{ skill: "words-context", correct: 0, total: 1, count: 5 }],
      },
    ],
  );
});

test("Mini exam excludes protected, held, retired, duplicate and previously used questions", () => {
  const review = [
    answer("choice-1"),
    answer("miss2", false, true),
    answer("ok2", true, true),
  ];
  const data = {
    practices: [session(review)],
    bookmarks: [
      {
        id: "saved",
        savedAt: "2027-01-01",
        list: "math",
        question: answer("choice-2"),
      },
    ],
  };
  const before = structuredClone(data);
  const [plan] = planMiniExams(
    data,
    [...bank.slice(0, 11), bank[0], { ...bank[11], retired: true }],
    new Set(["question:choice-3"]),
    new Set(["choice-4"]),
  );
  assert.deepEqual(plan.preview.skills, [
    { skill: "words-context", correct: 0, total: 1, count: 2 },
    { skill: "text-structure-purpose", correct: 1, total: 2, count: 3 },
  ]);
  assert.deepEqual(plan.available.get("words-context"), [
    "choice-0",
    "choice-5",
  ]);
  assert.equal(plan.available.get("text-structure-purpose")?.length, 5);
  assert.deepEqual(data, before);
  assert.doesNotMatch(
    JSON.stringify(plan.preview),
    /choice-|explanation|prompt/,
  );
});

test("Review separates skipped, incorrect and guessed answers without altering originals", () => {
  const review = [
    answer("miss"),
    { ...answer("skip"), selected: -1 },
    { ...answer("guess", true), guessed: true },
  ];
  const before = structuredClone(review);
  assert.deepEqual(
    filteredExamReview(review, "unanswered").map((x) => x.index),
    [1],
  );
  assert.deepEqual(
    filteredExamReview(review, "incorrect").map((x) => x.index),
    [0],
  );
  assert.deepEqual(
    filteredExamReview(review, "guessed").map((x) => x.index),
    [2],
  );
  assert.deepEqual(skillPerformance(review), [
    { skill: "words-context", correct: 1, total: 3 },
  ]);
  assert.deepEqual(review, before);
});
