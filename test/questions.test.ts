import assert from "node:assert/strict";
import test from "node:test";
import { questions, selectQuestions } from "../lib/questions.ts";

test("question-bank batches can load more questions without repeating earlier items", () => {
  assert.ok(questions.length > 27, "The fixture should contain more than one bank page.");
  const firstPage = selectQuestions("all", "all", 27);
  const secondPage = selectQuestions(
    "all",
    "all",
    27,
    "all",
    new Set(firstPage.map(question => question.id)),
    true,
  );
  const firstIds = new Set(firstPage.map(question => question.id));
  assert.equal(firstPage.length, 27);
  assert.ok(secondPage.length > 0);
  assert.ok(secondPage.every(question => !firstIds.has(question.id)));
  for (const question of [...firstPage, ...secondPage]) {
    assert.equal("correct" in question, false);
    assert.equal("explanation" in question, false);
  }
});
