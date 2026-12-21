import test from "node:test";
import assert from "node:assert/strict";
import { changeFocus, focusAt, remaining } from "../lib/domain/focus-timer.ts";
import {
  updateGlossary,
  approvedRevision,
  supersededTerms,
} from "../lib/domain/reviewer-glossary.ts";
import { graphEvaluate } from "../lib/graph.ts";

test("focus timer uses server deadlines, survives pause and restores elapsed history once", () => {
  const first = changeFocus(
    null,
    { action: "start", version: 0, minutes: 1 },
    1000,
  );
  assert.equal(remaining(first.active!, 2356), 58644);
  const paused = changeFocus(first, { action: "pause", version: 1 }, 2356);
  assert.equal(remaining(paused.active!, 10000000), 58644);
  const resumed = changeFocus(
    paused,
    { action: "resume", version: 2 },
    10000000,
  );
  const elapsed = focusAt(resumed, 12000000);
  assert.equal(elapsed.active, undefined);
  assert.deepEqual(elapsed.history, [
    {
      started: 1000,
      ended: 10058644,
      studiedMs: 60000,
      minutes: 1,
      completed: true,
    },
  ]);
  const second = changeFocus(
    resumed,
    { action: "start", version: 3, minutes: 5 },
    12000000,
  );
  const finished = changeFocus(
    second,
    { action: "finish", version: 4 },
    12002000,
  );
  assert.equal(finished.history.length, 2);
  assert.equal(finished.history[0].studiedMs, 2000);
  assert.equal(finished.history[0].completed, false);
  assert.deepEqual(finished.history[1], elapsed.history[0]);
});

test("invalid, duplicate and conflicting clock actions leave the original session unchanged", () => {
  for (const minutes of [0, 0.5, 121, "20", null]) {
    assert.throws(
      () => changeFocus(null, { action: "start", version: 0, minutes }, 50),
      /whole number/,
    );
  }
  const state = changeFocus(
    null,
    { action: "start", version: 0, minutes: 2 },
    100,
  );
  assert.throws(
    () => changeFocus(state, { action: "start", version: 0, minutes: 3 }, 110),
    { status: 409 },
  );
  assert.throws(
    () => changeFocus(state, { action: "resume", version: 1 }, 120),
    { status: 409 },
  );
  assert.throws(
    () => changeFocus(state, { action: "pause", version: 1 }, 120100),
    { status: 409 },
  );
  assert.equal(remaining(state.active!, 120), 119980);
});

test("offline scientific and graph calculations use the restricted math parser", () => {
  assert.equal(graphEvaluate("sqrt(81)+log(100)+sin(pi/2)", 0), 12);
  assert.equal(graphEvaluate("-x^2+3*x+4", 3), 4);
  assert.equal(Number.isFinite(graphEvaluate("1/0", 0)), false);
  assert.throws(() => graphEvaluate("window.location", 0));
});

const term = {
  action: "submit",
  english: "Rise",
  arabic: "ارتفاع",
  meaning: "Change in y.",
  example: "The rise is two units.",
};
test("term review needs a real pair, a second account, a decision note and current version", () => {
  for (const arabic of ["", "english", "123", "٣٣٣", "mixed لفظ"]) {
    assert.throws(
      () => updateGlossary([], "a", { ...term, arabic }, 1),
      /Arabic/,
    );
  }
  const terms = updateGlossary([], "a", term, 1);
  const id = terms[0].id;
  const approve = {
    action: "approve",
    id,
    version: 1,
    note: "Checked both terms.",
  };
  assert.throws(() => updateGlossary(terms, "a", approve, 2), { status: 403 });
  assert.throws(
    () => updateGlossary(terms, "b", { ...approve, note: "" }, 3),
    /comment/,
  );
  assert.throws(
    () => updateGlossary(terms, "b", { ...approve, version: 2 }, 4),
    { status: 409 },
  );
  assert.throws(
    () =>
      updateGlossary(
        terms,
        "b",
        { ...term, english: " RISE ", arabic: "مصطلح" },
        4,
      ),
    { status: 409 },
  );
  assert.equal(approvedRevision(terms[0]), undefined);
  updateGlossary(terms, "b", approve, 5);
  assert.throws(() => updateGlossary(terms, "b", approve, 6), { status: 409 });
  assert.deepEqual(approvedRevision(terms[0])?.decision, {
    reviewer: "b",
    note: approve.note,
    status: "approved",
    at: 5,
  });
});

test("only approved replacements supersede labels and aliases cannot be reused", () => {
  const terms = updateGlossary([], "a", term, 1);
  const id = terms[0].id;
  const decide = { id, action: "approve", version: 1, note: "Check reviewed." };
  updateGlossary(terms, "b", decide, 2);
  const replacement = {
    ...term,
    id,
    version: 1,
    english: "Vertical change",
    arabic: "تغير رأسي",
  };
  updateGlossary(terms, "a", replacement, 3);
  assert.deepEqual(supersededTerms(terms, "rise"), []);
  updateGlossary(terms, "b", { ...decide, version: 2, action: "reject" }, 4);
  assert.equal(approvedRevision(terms[0])?.english, "Rise");
  updateGlossary(terms, "a", { ...replacement, version: 2 }, 5);
  updateGlossary(terms, "b", { ...decide, version: 3 }, 6);
  assert.equal(terms[0].versions.length, 3);
  assert.deepEqual(
    supersededTerms(terms, "Surprise, rising, early risers."),
    [],
  );
  assert.deepEqual(supersededTerms(terms, "RISE and ارتفاع."), [
    ["Rise", "Vertical change"],
    ["ارتفاع", "تغير رأسي"],
  ]);
  assert.throws(() => updateGlossary(terms, "b", term, 8), { status: 409 });
});
