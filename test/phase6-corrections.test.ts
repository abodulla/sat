import test from "node:test";
import assert from "node:assert/strict";
import type { Answer, Ledger } from "../lib/domain/academic-review.ts";
import {
  prepare,
  project,
  revised,
} from "../lib/server/academic-calculation.ts";
import { questionVersion } from "../lib/server/academic-version.ts";
import { emptyData } from "../lib/domain/workspace.ts";
import type { ReviewItem, Data } from "../lib/domain/types.ts";
import { independent, released } from "../lib/domain/academic-evidence.ts";
import type { ClassAssignment } from "../lib/academy.ts";

const item: ReviewItem = {
  id: "q1",
  section: "math",
  category: "Algebra",
  options: ["4", "5"],
  prompt: "What is 2 + 2?",
  correct: 1,
  selected: 0,
  isCorrect: false,
  passage: "",
  explanation: "Original key",
};
const date = "2026-01-01T00:00:00.000Z";
const row: Answer = {
  source: "practice",
  attempt: "attempt",
  date,
  item,
  version: questionVersion(item),
  score: 0,
  total: 1,
};
const exam: Answer = { ...row, source: "exam", attempt: "sat" };
const ledger: Ledger = {
  cases: [
    {
      id: "issue",
      reviewer: "staff",
      student: "learner",
      answer: row,
      evidence: "Two pairs make four.",
      history: [
        { state: "accepted", reason: "Verified", at: date, by: "staff" },
      ],
    },
  ],
  corrections: [],
};
const data: Data = {
  ...emptyData(),
  practices: [
    {
      id: row.attempt,
      review: [item],
      section: "math",
      category: "Algebra",
      date,
      seconds: 20,
      correct: 0,
      total: 1,
      categoryStats: { Algebra: { correct: 0, total: 1 } },
      answers: { q1: 0 },
      questionIds: ["q1"],
    },
  ],
  mockExams: [
    {
      id: exam.attempt,
      startedAt: date,
      completedAt: date,
      correct: 0,
      total: 1,
      seconds: 20,
      modules: [
        {
          index: 0,
          section: "math",
          title: "Math",
          total: 1,
          correct: 0,
          seconds: 20,
          timedOut: false,
          review: [item],
        },
      ],
    },
  ],
};
test("Regrade only the exact question snapshot and bind the affected set, version and reason", () => {
  const other = { ...item, prompt: "What is 2 + 3?" };
  assert.notEqual(questionVersion(other), row.version);
  assert.equal(questionVersion({ ...item, selected: -1 }), row.version);
  const rows = [
    row,
    exam,
    {
      ...row,
      attempt: "unrelated",
      item: other,
      version: questionVersion(other),
    },
  ];
  const original = structuredClone(rows);
  const preview = (r: Answer[], reason = "Verified") =>
    prepare(r, ledger, "issue", "staff", reason, "0");
  const plan = preview(rows);
  assert.deepEqual(rows, original);
  assert.deepEqual(
    plan.preview.changes.map((r) => r.attempt),
    ["attempt", "sat"],
  );
  assert.notEqual(preview([row]).preview.token, plan.preview.token);
  assert.notEqual(
    preview(rows, "Another reason").preview.token,
    plan.preview.token,
  );
  assert.throws(() =>
    prepare(rows, ledger, "issue", "unassigned", "Verified", "0"),
  );
  assert.throws(() => preview([exam]));
  const changes = [
    {
      id: plan.preview.token,
      impacts: plan.impacts,
      by: "staff",
      at: date,
      revision: 1,
      reason: "Verified",
      dispute: "issue",
    },
  ];
  const effective = project(data, changes);
  assert.equal(effective.mockExams![0].correct, 1);
  assert.equal(effective.mockExams![0].modules[0].correct, 1);
  assert.equal(effective.practices[0].categoryStats.Algebra.correct, 1);
  assert.equal(data.practices[0].correct, 0);
  assert.deepEqual(project(effective, changes), effective);
  assert.deepEqual(project(effective, changes, true), data);
});
test("Numeric equivalents and skips retain answers and use the normal tolerance", () => {
  const numeric: ReviewItem = {
    ...item,
    options: [],
    correct: -1,
    selected: -1,
    answerType: "numeric",
    numericResponse: "1/2",
    numericAnswer: "1",
  };
  assert.equal(revised(numeric, "0.5").isCorrect, true);
  assert.equal(
    revised({ ...numeric, numericResponse: "" }, "0").isCorrect,
    false,
  );
  assert.throws(() => revised(numeric, "invalid"));
  assert.throws(() => revised(item, "100"));
  assert.equal(independent({ ...item, guessed: true }), false);
  assert.equal(independent({ ...item, assisted: true }), false);
  assert.equal(independent({ ...item, selected: -1 }), false);
  assert.equal(released(undefined), false);
  const held = { releaseAt: date, withholdSolutions: true } as ClassAssignment;
  assert.equal(released(held, Date.parse(date) - 1), false);
  assert.equal(released(held, Date.parse(date)), true);
});

test("Correction effects replay practice and exam reviews without leaking private dependencies", async () => {
  const { bindImpact } = await import("../lib/server/academic-impact.ts");
  const rows = [
    row,
    exam,
    { ...row, attempt: "untouched", version: "another" },
  ];
  const original = structuredClone(data);
  const { preview, impacts } = prepare(
    rows,
    ledger,
    "issue",
    "staff",
    "Verified",
    "0",
  );
  const record = {
    id: preview.token,
    dispute: "issue",
    revision: 1,
    by: "staff",
    at: date,
    reason: preview.reason,
    impacts,
  };
  const run = (revision: string) =>
    bindImpact(rows, record, preview, {
      data,
      monthly: { count: 1, revision },
      center: false,
    });
  const result = run("hidden");
  assert.equal(result.originalKey, "1");
  assert.equal(result.key, "0");
  assert.equal(result.version, row.version);
  const e = result.effects;
  assert.deepEqual(
    [
      e.practice,
      e.exam,
      e.classroom,
      e.mistakesBefore,
      e.mistakesAfter,
      e.unaffected,
    ],
    [1, 1, 0, 2, 0, 1],
  );
  assert.equal(e.renewals, null);
  assert.doesNotMatch(JSON.stringify(result), /hidden|learner/);
  assert.notEqual(result.token, run("changed").token);
  assert.deepEqual(data, original);
});
