import assert from "node:assert/strict";
import test from "node:test";
import { agentReviewedMistake } from "../lib/domain/agent-mastery.ts";
import {
  completedMistakes,
  filterCompletedMistakes,
} from "../lib/domain/completed-mistakes.ts";
import { masteryRecoveryCycles } from "../lib/domain/mastery-cycle.ts";
import { analyzeSkillMastery } from "../lib/domain/mastery.ts";
import { smartRevision } from "../lib/domain/smart-revision.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";

const start = Date.UTC(2026, 1, 1);
const hour = 3600000;
function item(id: string, overrides: Partial<ReviewItem> = {}): ReviewItem {
  return {
    id,
    section: "math",
    category: "Algebra",
    skill: "linear-one",
    prompt: "Solve for x.",
    passage: "",
    options: ["A", "B"],
    selected: 0,
    correct: 0,
    isCorrect: true,
    explanation: "Isolate the variable.",
    ...overrides,
  };
}
function attempt(
  id: string,
  hours: number,
  ...review: ReviewItem[]
): PracticeRecord {
  return {
    id,
    date: new Date(start + hours * hour).toISOString(),
    section: "math",
    category: "Algebra",
    total: review.length,
    correct: review.filter((q) => q.isCorrect).length,
    seconds: 45,
    categoryStats: {},
    answers: {},
    questionIds: review.map((q) => q.id),
    review,
  };
}

test("bookmarks never open recovery and assisted answers remain distinct from misses", () => {
  const data = emptyData();
  data.bookmarks = [
    {
      id: "b",
      list: "Review",
      savedAt: new Date(start).toISOString(),
      question: item("saved", { isCorrect: false }),
    },
  ];
  assert.deepEqual(completedMistakes(data, true), []);
  assert.deepEqual(masteryRecoveryCycles(data), []);
  assert.deepEqual(smartRevision(data, []), []);
  data.practices = [
    {
      ...attempt(
        "first",
        1,
        item("helped"),
        item("flagged"),
        item("guess", { guessed: true }),
        item("wrong", { isCorrect: false }),
      ),
      reflections: { helped: { hint: 1 }, flagged: { revisit: true } },
    },
  ];
  const all = completedMistakes(data, true);
  const filters = {
    section: "all",
    source: "all",
    category: "all",
    query: "",
  } as const;
  assert.equal(completedMistakes(data).length, 3);
  assert.equal(all.length, 4);
  for (const [kind, id] of [
    ["incorrect", "wrong"],
    ["requested", "flagged"],
    ["assisted", "helped"],
    ["guessed", "guess"],
  ] as const) {
    assert.deepEqual(
      filterCompletedMistakes(all, { ...filters, kind }).map(
        (q) => q.review.id,
      ),
      [id],
    );
  }
  assert.equal(
    agentReviewedMistake(data, { questionId: "flagged" }).found,
    true,
  );
  assert.equal(
    agentReviewedMistake(data, { questionId: "saved" }).found,
    false,
  );
  assert.equal(
    data.practices[0].review?.[0].assisted,
    undefined,
    "Do not edit stored results",
  );
});

test("an assisted success schedules independent follow-up and a repeat cannot postpone it", () => {
  const data = emptyData();
  data.practices = [
    {
      ...attempt("first", 1, item("helped")),
      reflections: { helped: { selfHelp: true } },
    },
    attempt("repeat", 24, item("helped")),
  ];
  const [review] = smartRevision(
    data,
    masteryRecoveryCycles(data),
    start + 25 * hour,
  );
  assert.equal(review.ready, true);
  assert.equal(review.misses, 0);
  assert.equal(review.due, start + hour);
  assert.match(review.detail, /independently/);
  assert.equal(
    analyzeSkillMastery([
      ...Array(10).fill(item("repeat")),
      item("repeat", { assisted: true }),
    ])[0].correct,
    0,
  );
});

test("old exposure, help, a diagnostic and repeated answers cannot satisfy the 48-hour check", () => {
  const data = emptyData();
  data.practices = [
    { ...attempt("old", -2, item("old-question")), review: undefined },
    attempt("open", 0, item("error", { isCorrect: false })),
    attempt("a", 1, ...Array.from({ length: 5 }, (_, i) => item("fresh" + i))),
    {
      ...attempt("hinted", 49, item("helped")),
      reflections: { helped: { hint: 1 } },
    },
    attempt(
      "repeat",
      50,
      item("helped"),
      item("old-question"),
      item("diagnostic-linear-one-01"),
    ),
  ];
  const cycles = masteryRecoveryCycles(data);
  assert.equal(cycles[0].newCorrect, 5);
  assert.equal(cycles[0].status, "building");
  assert.equal(smartRevision(data, cycles, start + 48 * hour)[0].ready, false);
  assert.match(
    smartRevision(data, cycles, start + 49 * hour)[0].detail,
    /48 hours/,
  );
  data.practices.push(attempt("new", 51, item("independent")));
  assert.equal(masteryRecoveryCycles(data)[0].status, "verified");
});

test("due recovery uses weakness, repeated misses and age while future reviews wait", () => {
  const data = emptyData();
  data.practices = [
    attempt("old", 0, item("a", { skill: "linear-one", isCorrect: false })),
    attempt(
      "next",
      1,
      item("b", { skill: "linear-two", isCorrect: false }),
      item("c", { skill: "linear-systems", isCorrect: false }),
    ),
    attempt(
      "latest",
      2,
      item("b", { skill: "linear-two", isCorrect: false }),
      item("d", { skill: "linear-one" }),
      item("e", { skill: "linear-functions" }),
    ),
  ];
  const queue = smartRevision(
    data,
    masteryRecoveryCycles(data),
    start + 4 * hour,
  );
  assert.deepEqual(
    queue.map((row) => row.id),
    ["linear-two", "linear-systems", "linear-one", "linear-functions"],
  );
  assert.equal(queue[0].misses, 2);
  assert.ok(queue.every((row) => row.detail.length > 15));
  assert.equal(queue[3].ready, false);
});

test("a previously saved solution is never a fresh answer, and a later bookmark does not rewrite history", () => {
  const data = emptyData();
  data.practices = [
    attempt("open", 0, item("error", { isCorrect: false })),
    attempt("check", 3, item("seen"), item("new")),
  ];
  data.bookmarks = ["seen", "new"].map((id, index) => ({
    id,
    list: "Later",
    savedAt: new Date(start + (index ? 5 : 2) * hour).toISOString(),
    question: item(id),
  }));
  const cycles = masteryRecoveryCycles(data);
  assert.equal(cycles[0].newCorrect, 1);
  assert.equal(completedMistakes(data).length, 1);
  assert.equal(smartRevision(data, cycles, start + 10 * hour)[0].misses, 1);
});
