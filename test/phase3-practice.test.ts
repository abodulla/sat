import assert from "node:assert/strict";
import test from "node:test";
import {
  emptyData,
  parseImport,
  type Data,
  type Question,
} from "../lib/core.ts";
import { dailyPriority } from "../lib/domain/daily-priority.ts";
import { completedMistakes } from "../lib/domain/completed-mistakes.ts";
import { masteryRecoveryCycles } from "../lib/domain/mastery-cycle.ts";
import { smartRevision } from "../lib/domain/smart-revision.ts";
import {
  practiceHints,
  readReflections,
} from "../lib/domain/practice-reflection.ts";
import { reminderEnabled, studyOptions } from "../lib/domain/study-options.ts";
import { gradePractice } from "../lib/scoring.ts";

const now = new Date("2026-12-21T10:00:00Z");
const q: Question = {
  id: "algebra-01",
  section: "math",
  category: "Algebra",
  skill: "linear-one",
  difficulty: "easy",
  passage: "",
  prompt: "x + 2 = 4. Find x.",
  options: ["2", "4", "6", "8"],
  correct: 0,
  explanation: "Subtract two from both sides.",
};

function practice(
  id: string,
  at: number,
  flags: { reviewRequested?: boolean; assisted?: boolean } = {},
) {
  const result = gradePractice([{ ...q, id }], [{ id, answer: 0, ...flags }]);
  return {
    ...result,
    id,
    date: new Date(at).toISOString(),
    section: q.section,
    category: q.category,
    answers: { [id]: 0 },
    questionIds: [id],
    seconds: 12,
  };
}

test("an unfinished exam takes priority over imminent coursework and a weak skill", () => {
  const data = emptyData();
  data.activeExam = { id: "pending" } as Data["activeExam"];
  data.practices = [
    practice(q.id, now.getTime() - 1000, { reviewRequested: true }),
  ];
  const { choices } = dailyPriority(
    data,
    [
      {
        id: "due",
        roomId: "room",
        roomName: "SAT",
        title: "Homework",
        source: "assignment",
        kind: "assignment",
        status: "open",
        startsAt: new Date(now.getTime() + 3600000).toISOString(),
        endsAt: null,
        durationMinutes: 20,
      },
    ],
    now,
  );
  assert.deepEqual(
    choices.slice(0, 3).map((c) => c.action),
    ["exams", "classroom", "mistakes"],
  );
  assert.equal(choices[1].commitment?.id, "due");
  assert.ok(choices.every((c) => c.reason.length > 0));
});

test("rest days avoid extra drills and short study windows limit recommendations", () => {
  const data = emptyData();
  data.studyPreferences = { weekdayMinutes: Array(7).fill(0) };
  assert.deepEqual(
    dailyPriority(data, [], now).choices.map((c) => c.action),
    ["plan"],
  );
  data.studyPreferences.weekdayMinutes.fill(10);
  assert.match(dailyPriority(data, [], now).choices[0].reason, /10-minute/);
});

test("explicit review is separate from guessing, and a hinted answer cannot advance mastery", () => {
  const data = emptyData();
  data.practices = [
    practice(q.id, now.getTime() - 1000, { reviewRequested: true }),
    practice("second", now.getTime(), { assisted: true }),
  ];
  const mistakes = completedMistakes(data);
  assert.equal(mistakes.length, 1);
  assert.equal(mistakes[0].review.reviewRequested, true);
  assert.equal(mistakes[0].review.guessed, undefined);
  const cycles = masteryRecoveryCycles(data);
  assert.equal(cycles[0].newCorrect, 0);
  assert.equal(smartRevision(data, cycles, now.getTime())[0].misses, 1);
  assert.equal(practiceHints(q.category).length, 2);
});

test("draft and replay preserve bounded question notes, time and hints without a second attempt", () => {
  const data = emptyData();
  const reflections = {
    [q.id]: { note: "Isolate x", hint: 2 as const, seconds: 12, revisit: true },
  };
  data.practices = [
    { ...practice(q.id, now.getTime(), { assisted: true }), reflections },
  ];
  data.activePractice = {
    id: "0d43fc25-8100-41ab-84ce-57f007961a4d",
    section: "math",
    category: "Algebra",
    difficulty: "all",
    questionIds: [q.id],
    answers: {},
    guesses: [],
    index: 0,
    start: now.getTime(),
    timerMinutes: 0,
    reflections,
    assisted: [q.id],
  };
  const result = parseImport(JSON.parse(JSON.stringify(data)));
  assert.equal(result.practices.length, 1);
  assert.deepEqual(result.practices[0].reflections, reflections);
  assert.deepEqual(result.activePractice?.reflections, reflections);
  assert.throws(() => readReflections(reflections, ["other"]));
  for (const bad of [
    { note: "a".repeat(601) },
    { hint: 3 },
    { seconds: -1 },
    { revisit: "yes" },
  ])
    assert.throws(() => readReflections({ [q.id]: bad }, [q.id]));
});

test("quiet study and sound preferences survive reload, exams and deadlines remain visible", () => {
  const options = studyOptions({
    quiet: true,
    volume: 40,
    muted: true,
    hidden: ["task", "assignment", "exam"],
  });
  const saved = parseImport({
    ...emptyData(),
    studyOptions: options,
  }).studyOptions;
  assert.deepEqual(saved, {
    quiet: true,
    volume: 40,
    muted: true,
    hidden: ["task"],
  });
  assert.equal(reminderEnabled(saved, "task"), false);
  assert.equal(reminderEnabled(saved, "assignment"), true);
  assert.equal(reminderEnabled(saved, "exam"), true);
  assert.equal(studyOptions({ volume: 101 }).volume, 25);
});
