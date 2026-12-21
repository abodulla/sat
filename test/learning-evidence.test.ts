import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import {
  accuracy,
  totalsByCategory,
  weakestArea,
} from "../lib/domain/analytics.ts";
import { completedMistakes } from "../lib/domain/completed-mistakes.ts";
import { completedLearningSessions } from "../lib/domain/learning-evidence.ts";
import type { MockExamResult } from "../lib/domain/exam-types.ts";
import type { PracticeRecord, ReviewItem } from "../lib/domain/types.ts";

function answer(id: string, isCorrect: boolean): ReviewItem {
  return {
    id,
    section: "rw",
    category: "Craft & Structure",
    passage: "The original passage.",
    prompt: "What does the passage suggest?",
    options: ["A", "B", "C", "D"],
    selected: isCorrect ? 1 : 0,
    correct: 1,
    isCorrect,
    explanation: "Use the context.",
  };
}
function exam(id = "exam-1"): MockExamResult {
  return {
    id,
    startedAt: "2026-12-05T10:00:00Z",
    completedAt: "2026-12-05T11:00:00Z",
    correct: 1,
    total: 2,
    seconds: 3600,
    modules: [
      {
        index: 0,
        title: "Reading",
        section: "rw",
        correct: 1,
        total: 2,
        seconds: 3600,
        timedOut: false,
        review: [answer("miss", false), answer("right", true)],
      },
    ],
  };
}
function practice(id = "practice-1"): PracticeRecord {
  return {
    id,
    date: "2026-12-04T10:00:00Z",
    section: "rw",
    category: "Craft & Structure",
    correct: 2,
    total: 3,
    seconds: 100,
    answers: {},
    questionIds: [],
    categoryStats: { "Craft & Structure": { correct: 2, total: 3 } },
  };
}

test("exam-only learners receive overall skill evidence and the same reviewed mistakes", () => {
  const data = emptyData();
  data.mockExams = [exam()];
  data.activeExam = {
    id: "unfinished",
    accessToken: "private-token",
    answers: { ungraded: 0 },
    questionIndex: 0,
  };
  assert.deepEqual(totalsByCategory(data)["Craft & Structure"], {
    wrong: 1,
    seen: 2,
    right: 1,
  });
  assert.equal(weakestArea(data), "Craft & Structure");
  assert.deepEqual(
    completedMistakes(data).map((item) => item.review.id),
    ["miss"],
  );
  assert.equal(
    accuracy(data),
    null,
    "The explicitly practice-scoped metric must retain its meaning.",
  );
  assert.ok(
    !JSON.stringify(completedLearningSessions(data)).includes("private-token"),
  );
  assert.ok(
    !JSON.stringify(completedLearningSessions(data)).includes("ungraded"),
  );
});

test("legacy practice aggregates combine with exams without double counting review snapshots", () => {
  const data = emptyData();
  data.practices = [practice()];
  data.practices[0].review = [answer("partial-review", false)];
  data.mockExams = [exam()];
  assert.deepEqual(totalsByCategory(data)["Craft & Structure"], {
    wrong: 2,
    seen: 5,
    right: 3,
  });
  assert.equal(accuracy(data), 67);
  assert.equal(completedMistakes(data).length, 2);
});

test("a repeated imported sitting counts once but another sitting of the same questions counts separately", () => {
  const data = emptyData();
  data.practices = [practice("exam-1")];
  data.mockExams = [exam(), exam(), exam("exam-2")];
  assert.equal(completedLearningSessions(data).length, 2);
  assert.deepEqual(totalsByCategory(data)["Craft & Structure"], {
    wrong: 2,
    seen: 4,
    right: 2,
  });
  assert.equal(completedMistakes(data).length, 2);
});

test("valid reviewed answers fill missing aggregates and invalid completion dates stay excluded", () => {
  const data = emptyData();
  data.practices = [
    {
      ...practice(),
      categoryStats: {},
      review: [answer("review-only", false)],
    },
  ];
  data.mockExams = [{ ...exam(), completedAt: "not-completed" }];
  assert.deepEqual(totalsByCategory(data)["Craft & Structure"], {
    wrong: 1,
    seen: 1,
    right: 0,
  });
  assert.equal(completedMistakes(data).length, 1);
});

test("an old exam without review snapshots does not hide an imported practice aggregate", () => {
  const data = emptyData();
  data.practices = [practice("exam-1")];
  const oldExam = exam();
  oldExam.modules[0].review = [];
  data.mockExams = [oldExam];
  assert.deepEqual(totalsByCategory(data)["Craft & Structure"], {
    wrong: 1, seen: 3, right: 2,
  });
});
