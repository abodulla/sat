import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gradePractice } from "../lib/scoring.ts";
import type { Question } from "../lib/core.ts";
const questions = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../lib/questions.json", import.meta.url)),
    "utf8",
  ),
) as Question[];
test("original question bank covers all SAT categories and has unique IDs", () => {
  assert.equal(questions.length, 120);
  assert.equal(questions.filter((q) => q.section === "rw").length, 62);
  assert.ok(questions.filter((q) => q.section === "math").length >= 44);
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) {
    assert.ok(q.options.length >= 2);
    assert.ok(q.correct >= 0 && q.correct < q.options.length);
    assert.ok(q.explanation.length > 10);
  }
  assert.equal(new Set(questions.map((q) => q.category)).size, 8);
});
test("grading returns explanations only after the submitted answers are graded", () => {
  const chosen = questions.slice(0, 3);
  const r = gradePractice(
    questions,
    chosen.map((q, i) => ({ id: q.id, answer: i === 0 ? q.correct : -1 })),
  );
  assert.equal(r.total, 3);
  assert.equal(r.correct, 1);
  assert.equal(r.review[1].selected, -1);
  assert.ok(r.review[0].explanation.length > 0);
  assert.equal(
    Object.values(r.categoryStats).reduce((n, s) => n + s.total, 0),
    3,
  );
});
test("grading rejects duplicate, unknown and invalid answers", () => {
  assert.throws(
    () =>
      gradePractice(questions, [
        { id: questions[0].id, answer: 0 },
        { id: questions[0].id, answer: 1 },
      ]),
    /duplicate/,
  );
  assert.throws(
    () => gradePractice(questions, [{ id: "fake", answer: 0 }]),
    /invalid/i,
  );
  assert.throws(
    () => gradePractice(questions, [{ id: questions[0].id, answer: 20 }]),
    /invalid/i,
  );
  assert.throws(
    () => gradePractice(questions, [{ id: questions[0].id, answer: 1.5 }]),
    /format/i,
  );
});
