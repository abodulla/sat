import assert from "node:assert/strict";
import test from "node:test";
import type { Bookmark, ReviewItem } from "../lib/domain/types.ts";
import { filterSavedQuestions, gradeSavedRetry, savedOutcome, type SavedQuestionFilters } from "../lib/domain/saved-questions.ts";

const base: ReviewItem = {
  id: "saved-algebra", section: "math", category: "Algebra", passage: "",
  prompt: "Solve 2x = 8.", options: ["2", "3", "4", "8"],
  correct: 2, selected: 0, isCorrect: false, explanation: "Divide by two.",
};
const numeric: ReviewItem = {
  ...base, id: "saved-fraction", answerType: "numeric", options: [],
  selected: -1, correct: -1, numericAnswer: "1/4", numericResponse: "", isCorrect: false,
};
const makeBookmark = (question: ReviewItem, list: string, savedAt: string): Bookmark => ({
  id: question.id, question, list, savedAt,
});
const items = [
  makeBookmark(base, "all", "2026-12-01T12:00:00Z"),
  makeBookmark(numeric, "Fractions", "2026-12-02T12:00:00Z"),
  makeBookmark({ ...base, id: "saved-reading", section: "rw", category: "Information and Ideas", passage: "An ancient river.", prompt: "Which detail supports the claim?", selected: 2, isCorrect: true }, "Reading", "2026-12-03T12:00:00Z"),
];
const filters: SavedQuestionFilters = {
  list: null, section: null, category: null, outcome: null, query: "", sort: "recent",
};

test("saved question filters compose without treating a list named all as a wildcard", () => {
  assert.equal(filterSavedQuestions(items, filters).length, 3);
  assert.deepEqual(filterSavedQuestions(items, { ...filters, list: "all" }).map(item => item.id), [base.id]);
  assert.deepEqual(filterSavedQuestions(items, { ...filters, section: "rw", query: " ANCIENT " }).map(item => item.id), ["saved-reading"]);
  assert.equal(filterSavedQuestions(items, { ...filters, section: "math", outcome: "correct" }).length, 0);
  assert.equal(filterSavedQuestions(items, { ...filters, category: "Algebra" }).length, 2);
  assert.equal(filterSavedQuestions(items, { ...filters, outcome: "skipped" })[0].id, numeric.id);
});

test("sorting prioritizes original mistakes without mutating the saved collection", () => {
  const original = items.map(item => item.id);
  assert.deepEqual(filterSavedQuestions(items, filters).map(item => item.id), ["saved-reading", numeric.id, base.id]);
  assert.deepEqual(filterSavedQuestions(items, { ...filters, sort: "oldest" }).map(item => item.id), original);
  assert.deepEqual(filterSavedQuestions(items, { ...filters, sort: "mistakes" }).map(item => item.id), [base.id, numeric.id, "saved-reading"]);
  assert.deepEqual(items.map(item => item.id), original);
});

test("original skipped answers and retry grading remain independent", () => {
  assert.equal(savedOutcome(base), "incorrect");
  assert.equal(savedOutcome({ ...base, selected: -1 }), "skipped");
  assert.equal(savedOutcome(numeric), "skipped");
  assert.equal(savedOutcome({ ...numeric, numericResponse: "1/4", isCorrect: true }), "correct");
  assert.equal(gradeSavedRetry(base, 2), true);
  assert.equal(gradeSavedRetry(base, 1), false);
  for (const invalid of [null, "2", -1, 4, 1.5]) assert.equal(gradeSavedRetry(base, invalid), null);
  assert.equal(gradeSavedRetry(numeric, "0.25"), true);
  assert.equal(gradeSavedRetry(numeric, " 2/8 "), true);
  assert.equal(gradeSavedRetry(numeric, "1/2"), false);
  for (const invalid of [null, "", "1/0", "abc", 0.25]) assert.equal(gradeSavedRetry(numeric, invalid), null);
  assert.equal(base.selected, 0);
  assert.equal(base.isCorrect, false);
  assert.equal(numeric.numericResponse, "");
});
