import assert from "node:assert/strict";
import test from "node:test";
import {
  parseImport,
  emptyData,
  type PracticeRecord,
  type Question,
} from "../lib/core.ts";
import {
  retainsPracticeHints,
  readReflections,
  replayRows,
  isAssisted,
  practiceHints,
} from "../lib/domain/practice-reflection.ts";
import { satSkills } from "../lib/domain/sat-skills.ts";
import { nextMissedPracticeFocus } from "../lib/domain/practice-recovery-focus.ts";
import { gradePractice } from "../lib/scoring.ts";

const first: Question = {
  id: "item-a",
  section: "math",
  category: "Algebra",
  skill: "linear-one",
  difficulty: "easy",
  prompt: "Solve x + 3 = 6",
  passage: "",
  options: ["3", "4", "6", "9"],
  correct: 0,
  explanation: "Subtract 3 from both sides.",
};
const second: Question = {
  ...first,
  id: "item-b",
  prompt: "Solve x + 2 = 6",
  correct: 1,
  explanation: "Subtract 2 from both sides.",
};

test("all SAT skills have progressive, answer-free prompts", () => {
  const strategies = satSkills().map(({ id, domain }) => {
    const hints = practiceHints(domain, id);
    assert.equal(hints.length, 2);
    assert.notEqual(hints[0], hints[1]);
    return hints[1];
  });
  assert.equal(new Set(strategies).size, satSkills().length);
});

test("hints and reported help override contradictory independent answers during grading", () => {
  const answers = [first, second].map(({ id, correct }) => ({
    id,
    answer: correct,
    assisted: false,
  }));
  const reflections = readReflections(
    {
      [first.id]: { hint: 1, hintAt: [8], compare: [0, 3] },
      [second.id]: { selfHelp: true, revisit: true },
    },
    [first.id, second.id],
  );
  const result = gradePractice([first, second], answers, reflections);
  assert.equal(result.correct, 2);
  assert.equal(
    result.review.every((row) => isAssisted(row)),
    true,
  );
  assert.equal(result.review[1].reviewRequested, true);
  assert.equal(nextMissedPracticeFocus(result.review)?.missed, 2);
  assert.equal(isAssisted({ assisted: false }, { hint: 2 }), true);
  assert.equal(
    isAssisted({}, { compare: [0, 2], note: "My reasoning" }),
    true,
  );
});

test("clearing a choice comparison preserves assistance through draft recovery and grading", () => {
  const original = { id: "draft", reflections: { [first.id]: { compare: [0, 2] as [number, number] } } };
  const cleared = readReflections({ [first.id]: { compared: true } }, [first.id]);
  assert.equal(retainsPracticeHints(original, { id: "draft" }), false);
  assert.equal(retainsPracticeHints(original, { id: "draft", reflections: cleared }), true);
  const result = gradePractice([first], [{ id: first.id, answer: first.correct }], cleared);
  assert.equal(result.review[0].assisted, true);
  assert.equal(isAssisted({}, { note: "My own reasoning" }), false);
});

test("practice replay preserves question order, feedback, guesses, help and timing without changing history", () => {
  const ids = [second.id, first.id];
  const reflections = readReflections(
    {
      [second.id]: {
        hint: 2,
        hintAt: [5, 11],
        seconds: 17,
        note: "My reasoning",
        compare: [1, 2],
      },
      [first.id]: { seconds: 12 },
    },
    ids,
  );
  const graded = gradePractice(
    [first, second],
    [
      { id: second.id, answer: 2, guessed: true },
      { id: first.id, answer: -1 },
    ],
    reflections,
  );
  const record: PracticeRecord = {
    ...graded,
    review: graded.review.slice().reverse(),
    questionIds: ids,
    reflections,
    id: "saved",
    date: "2026-06-01T12:00:00Z",
    section: "math",
    category: "Algebra",
    answers: { [second.id]: 2 },
    seconds: 29,
  };
  const data = parseImport(
    JSON.parse(JSON.stringify({ ...emptyData(), practices: [record] })),
  );
  const before = JSON.stringify(data);
  for (let i = 0; i < 2; i++) {
    const rows = replayRows(data.practices[0]);
    assert.deepEqual(rows, graded.review);
    assert.equal(rows[0].guessed, true);
    assert.equal(rows[0].assisted, true);
    assert.equal(rows[1].selected, -1);
    assert.equal(rows[1].explanation, first.explanation);
    assert.deepEqual(data.practices[0].reflections, reflections);
  }
  assert.equal(JSON.stringify(data), before);
  const numeric = {
    ...graded.review[0],
    answerType: "numeric" as const,
    options: [],
    numericAnswer: "3",
    numericResponse: "6/2",
  };
  assert.deepEqual(
    replayRows({ ...record, questionIds: [], review: [numeric] }),
    [numeric],
  );
});

test("invalid comparison positions and fabricated hint history do not enter snapshots", () => {
  for (const detail of [
    { compare: [0, 0] },
    { compare: [0, 4] },
    { compare: [1] },
    { compare: [0.5, 1] },
    { selfHelp: 1 },
    { hint: 2, hintAt: [20, 3] },
    { hint: 1, hintAt: [0, 1] },
    { hintAt: [3] },
    { hint: 1, hintAt: [-1] },
  ]) {
    assert.throws(
      () => readReflections({ [first.id]: detail }, [first.id]),
      /reflection/,
    );
  }
});

test("same-session writes cannot erase hints but a new set or discard can replace the draft", () => {
  const draft = { id: "draft", reflections: { one: { hint: 2 as const } } };
  assert.equal(
    retainsPracticeHints(draft, {
      id: "draft",
      reflections: { one: { hint: 1 } },
    }),
    false,
  );
  assert.equal(retainsPracticeHints(draft, { id: "draft" }), false);
  assert.equal(retainsPracticeHints(draft, draft), true);
  assert.equal(retainsPracticeHints(draft, undefined), true);
  assert.equal(retainsPracticeHints(draft, { id: "replacement" }), true);
});
