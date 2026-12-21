import test from "node:test";
import { readFileSync } from "node:fs";
import {
  createExamQuestionSets,
  gradeExamModule,
  completeExam,
} from "../lib/domain/mock-exams.ts";
import { parseImport } from "../lib/domain/backups.ts";
import assert from "node:assert/strict";
import { emptyData } from "../lib/core.ts";
import { practiceSetupFor } from "../features/studio/model.ts";
import type {
  Data,
  Question,
  ReviewItem,
  StudyTask,
} from "../lib/domain/types.ts";
import {
  calendarDays,
  isDateKey,
  MAX_BOOKMARKS,
  normalizeStudyData,
  normalizeTaskSchedule,
  practiceMinutesOnDate,
  setTaskCompletion,
  shiftMonth,
  studyGoal,
  toggleBookmark,
} from "../lib/domain/study.ts";

test("study tasks open their section or domain and retain mixed practice for general tasks", () => {
  for (const [topic, section, category] of [
    ["Math", "math", "all"],
    ["Reading & Writing", "rw", "all"],
    ["Algebra", "math", "Algebra"],
    ["Expression of Ideas", "rw", "Expression of Ideas"],
    ["General", "all", "all"],
    ["Mixed practice", "all", "all"],
    ["Custom task", "all", "all"],
  ]) {
    const setup = practiceSetupFor(topic);
    assert.equal(setup.section, section, topic);
    assert.equal(setup.category, category, topic);
  }
});

test("question bank practice preserves filters and matching pool size", () => {
  const topic = "Problem Solving & Data Analysis";
  const setup = practiceSetupFor(topic, 8, false, {
    section: "math", difficulty: "hard", skill: "probability", practiceTotal: 1,
  });
  assert.equal(setup.section, "math");
  assert.equal(setup.category, topic);
  assert.equal(setup.difficulty, "hard");
  assert.equal(setup.skill, "probability");
  assert.equal(setup.practiceTotal, 1);
  assert.equal(setup.count, 8);
});

const reviewed: ReviewItem = {
  id: "teacher-original-question",
  section: "math",
  category: "Algebra",
  passage: "",
  prompt: "What is the solution to 2x = 8?",
  options: ["2", "3", "4", "8"],
  selected: 0,
  correct: 2,
  explanation: "Divide both sides by 2 to get x = 4.",
  isCorrect: false,
};

test("study calendar validates real dates, leap years, month layout and year rollover", () => {
  assert.equal(isDateKey("2024-02-29"), true);
  assert.equal(isDateKey("2026-02-29"), false);
  assert.equal(isDateKey("2026-02-30"), false);
  assert.equal(isDateKey("2026-13-01"), false);
  assert.equal(isDateKey("2026-2-01"), false);
  assert.equal(isDateKey("2026-10-24T10:00:00Z"), false);
  const days = calendarDays("2024-02");
  assert.deepEqual(days.slice(0, 5), [null, null, null, null, "2024-02-01"]);
  assert.equal(days.filter(Boolean).length, 29);
  assert.equal(days.length % 7, 0);
  assert.equal(days.includes("2024-02-29"), true);
  assert.deepEqual(calendarDays("2026-13"), []);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
});

test("study import preserves old workspaces and ignores invalid optional scheduling data", () => {
  assert.deepEqual(normalizeStudyData({}), {});
  assert.deepEqual(normalizeTaskSchedule({}), {});
  assert.equal(studyGoal(emptyData()), 30);
  assert.deepEqual(normalizeStudyData({ studyGoalMinutes: 60 }), {
    studyGoalMinutes: 60,
  });
  for (const value of [0, 4, 241, 12.5, Infinity, "30", null]) {
    assert.deepEqual(normalizeStudyData({ studyGoalMinutes: value }), {});
  }
  assert.deepEqual(
    normalizeTaskSchedule({
      scheduledFor: "2026-02-30",
      estimatedMinutes: -1,
      done: false,
      completedAt: "2026-10-24T12:00:00Z",
    }),
    {},
  );
  assert.deepEqual(
    normalizeTaskSchedule({
      scheduledFor: "2026-10-24",
      estimatedMinutes: 25,
      done: true,
      completedAt: "2026-10-24T12:00:00Z",
    }),
    {
      scheduledFor: "2026-10-24",
      estimatedMinutes: 25,
      completedAt: "2026-10-24T12:00:00.000Z",
    },
  );
});

test("completion records the completion day rather than the task creation day and clears it when reopened", () => {
  const original: StudyTask = {
    id: "task-1",
    title: "Review algebra",
    category: "Algebra",
    done: false,
    createdAt: "2026-10-01T12:00:00Z",
    scheduledFor: "2026-10-24",
    estimatedMinutes: 20,
  };
  const completed = setTaskCompletion(
    original,
    true,
    new Date("2026-10-24T12:00:00Z"),
  );
  assert.equal(completed.completedAt, "2026-10-24T12:00:00.000Z");
  assert.equal(completed.createdAt, original.createdAt);
  assert.equal(completed.scheduledFor, original.scheduledFor);
  assert.equal(original.done, false);
  assert.equal(setTaskCompletion(completed, false).completedAt, undefined);
});

test("daily goal sums practice seconds on the local calendar date without counting planned task estimates", () => {
  const data = emptyData();
  const record = {
    id: "practice",
    section: "math" as const,
    category: "Algebra",
    correct: 1,
    total: 1,
    categoryStats: {},
    answers: {},
    questionIds: [],
  };
  data.practices = [
    { ...record, date: new Date(2026, 9, 24, 12).toISOString(), seconds: 90 },
    {
      ...record,
      id: "second",
      date: new Date(2026, 9, 24, 16).toISOString(),
      seconds: 90,
    },
    {
      ...record,
      id: "other-day",
      date: new Date(2026, 9, 23, 12).toISOString(),
      seconds: 600,
    },
    { ...record, id: "invalid", date: "not-a-date", seconds: 600 },
    {
      ...record,
      id: "negative",
      date: new Date(2026, 9, 24, 12).toISOString(),
      seconds: -100,
    },
  ];
  data.tasks = [
    {
      id: "planned",
      title: "A planned task",
      category: "General",
      done: false,
      createdAt: "2026-10-24",
      scheduledFor: "2026-10-24",
      estimatedMinutes: 120,
    },
  ];
  assert.equal(practiceMinutesOnDate(data, "2026-10-24"), 3);
  assert.equal(practiceMinutesOnDate(data, "2026-10-23"), 10);
  assert.equal(practiceMinutesOnDate(data, "invalid"), 0);
});

test("bookmarking preserves teacher-written reviewed snapshots and toggles without mutating previous data", () => {
  const original = emptyData();
  const saved = toggleBookmark(original, reviewed, "  Algebra to review  ");
  assert.equal(original.bookmarks, undefined);
  assert.equal(saved.bookmarks?.length, 1);
  assert.equal(saved.bookmarks?.[0].list, "Algebra to review");
  assert.deepEqual(saved.bookmarks?.[0].question, reviewed);
  assert.notEqual(saved.bookmarks?.[0].question.options, reviewed.options);
  assert.equal(toggleBookmark(saved, reviewed).bookmarks?.length, 0);
  assert.throws(
    () => toggleBookmark(original, { ...reviewed, explanation: "" }),
    /completed question reviews/,
  );
});

test("bookmark imports reject incomplete answer snapshots, deduplicate questions and normalize list names", () => {
  const savedAt = "2026-10-24T12:00:00Z";
  const payload = {
    bookmarks: [
      { question: reviewed, savedAt, list: "  Algebra  " },
      { question: reviewed, savedAt, list: "Duplicate" },
      {
        question: {
          ...reviewed,
          id: "ungraded",
          correct: undefined,
          explanation: undefined,
        },
        savedAt,
        list: "Bad",
      },
      { question: { ...reviewed, id: "invalid-answer", correct: 9 }, savedAt },
      { question: { ...reviewed, id: "invalid-date" }, savedAt: "invalid" },
      {
        question: { ...reviewed, id: "recomputed", isCorrect: true },
        savedAt,
        list: "",
      },
    ],
  };
  const normalized = normalizeStudyData(payload);
  assert.equal(normalized.bookmarks?.length, 2);
  assert.equal(normalized.bookmarks?.[0].list, "Algebra");
  assert.equal(normalized.bookmarks?.[0].savedAt, "2026-10-24T12:00:00.000Z");
  assert.equal(normalized.bookmarks?.[1].list, "Saved questions");
  assert.equal(normalized.bookmarks?.[1].question.isCorrect, false);
});

test("bookmark capacity is bounded when importing or saving new questions", () => {
  const bookmarks = Array.from({ length: MAX_BOOKMARKS + 10 }, (_, index) => ({
    id: `q-${index}`,
    savedAt: "2026-10-24T12:00:00Z",
    list: "Saved questions",
    question: { ...reviewed, id: `q-${index}` },
  }));
  const normalized = normalizeStudyData({ bookmarks });
  assert.equal(normalized.bookmarks?.length, MAX_BOOKMARKS);
  const data: Data = { ...emptyData(), ...normalized };
  assert.throws(() => toggleBookmark(data, reviewed), /up to 200/);
});

test("long reviewed snapshots cannot grow saved-question storage without a bound", () => {
  const longQuestion = {
    ...reviewed,
    prompt: "p".repeat(4000),
    passage: "x".repeat(6000),
    explanation: "e".repeat(4000),
  };
  const imports = Array.from({ length: 80 }, (_, index) => ({
    id: `long-${index}`,
    savedAt: "2026-10-24T12:00:00Z",
    list: "Long reviews",
    question: { ...longQuestion, id: `long-${index}` },
  }));
  assert.throws(() => normalizeStudyData({ bookmarks: imports }), /512 KiB/);
  let data = emptyData();
  let stored = 0;
  for (let index = 0; index < 80; index++) {
    try {
      data = toggleBookmark(data, { ...longQuestion, id: `long-${index}` });
      stored++;
    } catch (error) {
      assert.match((error as Error).message, /512 KiB/);
      break;
    }
  }
  assert.ok(stored > 0 && stored < 80);
});

test("daily goal includes mock exam minutes on their completion day and counts each attempt once", () => {
  const data = emptyData();
  const exam = {
    id: "mock-1",
    startedAt: new Date(2026, 9, 23, 23).toISOString(),
    completedAt: new Date(2026, 9, 24, 12).toISOString(),
    seconds: 1200,
    correct: 30,
    total: 40,
    modules: [],
  };
  data.mockExams = [exam, { ...exam }];
  assert.equal(practiceMinutesOnDate(data, "2026-10-24"), 20);
  assert.equal(practiceMinutesOnDate(data, "2026-10-23"), 0);
  data.practices = [
    {
      id: "mock-1",
      date: exam.completedAt,
      section: "math",
      category: "Mock",
      seconds: 1200,
      correct: 30,
      total: 40,
      categoryStats: {},
      answers: {},
      questionIds: [],
    },
  ];
  assert.equal(practiceMinutesOnDate(data, "2026-10-24"), 20);
});

test("backup round-trip retains calendar schedules, goals, bookmarked exam reviews and exam snapshots together", () => {
  const bank = JSON.parse(
    readFileSync(new URL("../lib/questions.json", import.meta.url), "utf8"),
  ) as Question[];
  const sets = createExamQuestionSets(bank, () => 0.5);
  const modules = sets.map((ids, index) =>
    gradeExamModule(
      bank,
      ids,
      Object.fromEntries(
        ids.map((id) => [
          id,
          bank.find((question) => question.id === id)!.correct,
        ]),
      ),
      index,
      60,
      false,
    ),
  );
  const result = completeExam(
    "exam-complete",
    "2026-10-24T12:00:00.000Z",
    "2026-10-24T12:04:00.000Z",
    modules,
  );
  const task = setTaskCompletion(
    {
      id: "scheduled",
      title: "Review exam mistakes",
      category: "General",
      done: false,
      createdAt: "2026-10-20T12:00:00.000Z",
      scheduledFor: "2026-10-24",
      estimatedMinutes: 15,
    },
    true,
    new Date("2026-10-24T13:00:00.000Z"),
  );
  const workspace: Data = {
    ...emptyData(),
    tasks: [task],
    studyGoalMinutes: 45,
    mockExams: [result],
    activeExam: {
      id: "4a6530e4-ec34-45ed-a816-5edb8bde7a26",
      accessToken: "a".repeat(64),
      answers: { [sets[0][0]]: 0 },
      questionIndex: 2,
      moduleIndex: 0,
    },
  };
  const withBookmark = toggleBookmark(
    workspace,
    modules[0].review[0],
    "Mock exam review",
  );
  const restored = parseImport(JSON.parse(JSON.stringify(withBookmark)));
  assert.deepEqual(restored, withBookmark);
  assert.equal(
    restored.bookmarks?.[0].question.explanation,
    modules[0].review[0].explanation,
  );
  assert.equal(restored.mockExams?.[0].total, 32);
});
