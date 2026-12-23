import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyData,
  parseImport,
  type StudyTask,
  type PracticeRecord,
} from "../lib/core.ts";
import { dailyPriority } from "../lib/domain/daily-priority.ts";
import type { StudyCommitment } from "../lib/domain/study-commitments.ts";
import {
  insertStudyTask,
  recoveryPreview,
  applyRecovery,
  movedTask,
  completeScheduledRevisions,
} from "../lib/domain/study-recovery.ts";
import {
  proposeStudyPlan,
  applyStudyPlan,
} from "../lib/domain/study-planning.ts";
const now = new Date("2026-12-21T10:00:00");
const today = "2026-12-21";
const future = "2026-12-22";
const overdue = "2026-12-20";
const task = (id: string, overrides: Partial<StudyTask> = {}): StudyTask => ({
  title: id + " task",
  id,
  category: "Algebra",
  done: false,
  scheduledFor: overdue,
  estimatedMinutes: 15,
  createdAt: "2026-12-19T10:00:00.000Z",
  ...overrides,
});
const roomId = "524fe3c3-6059-4145-923b-f673c3920df2";
const assignmentId = "b11046f1-5612-4d4f-8ca7-a26e33b7031b";
const exam: StudyCommitment = {
  id: assignmentId,
  title: "Class exam",
  roomId,
  roomName: "SAT",
  source: "assignment",
  kind: "exam",
  startsAt: "2026-12-21T15:30:00",
  endsAt: null,
  durationMinutes: 20,
  status: "open",
};

test("recovery respects capacity, completed work and manual moves, and replay is a no-op", () => {
  const data = emptyData();
  data.studyPreferences = {
    weekdayMinutes: [0, 30, 0, 30, 30, 30, 30],
    targetDate: "2026-12-24",
  };
  data.tasks = [
    task("done", { done: true }),
    movedTask(task("manual"), "2026-12-18"),
    task("today", { scheduledFor: today }),
    task("missed"),
    task("second"),
    task("third"),
    task("fourth"),
  ];
  const original = structuredClone(data);
  const moves = recoveryPreview(data, [], now).map((item) => item.move);
  assert.deepEqual(data, original);
  assert.deepEqual(
    moves.map((m) => m.to),
    ["", today, "2026-12-23", "2026-12-23", ""],
  );
  const updated = applyRecovery(data, [], now, moves);
  assert.deepEqual(updated.tasks.slice(0, 3), data.tasks.slice(0, 3));
  assert.strictEqual(applyRecovery(updated, [], now, moves), updated);
  assert.deepEqual(parseImport(updated).tasks, updated.tasks);
  assert.throws(
    () =>
      applyRecovery(
        data,
        [],
        now,
        moves.map((move) => ({ ...move, to: today })),
      ),
    /too little time/,
  );
  assert.throws(
    () =>
      applyRecovery(
        {
          ...data,
          tasks: data.tasks.map((t) =>
            t.id === "missed" ? { ...t, done: true } : t,
          ),
        },
        [],
        now,
        moves,
      ),
    /checklist changed/,
  );
});

test("recovery allows manual adjustments while protecting classroom deadlines and linked plans", () => {
  const data = emptyData();
  data.studyGoalMinutes = 60;
  data.tasks = [
    task("assignment", {
      generatedPlan: {
        kind: "assignment",
        roomId,
        assignmentId,
        key: "assignment:" + roomId + ":" + assignmentId,
        sourceRevision: "plan-v1-0000000000000000",
      },
    }),
    task("personal"),
  ];
  const moves = recoveryPreview(data, [exam], now).map((row) => row.move);
  assert.equal(moves[0].to, today);
  assert.throws(
    () => applyRecovery(data, [exam], now, [{ ...moves[0], to: future }]),
    /deadline/,
  );
  assert.throws(
    () => applyRecovery(data, [{ ...exam, status: "submitted" }], now, moves),
    /Only open/,
  );
  assert.throws(() => applyRecovery(data, [], now, moves), /Only open/);
  const adjusted = applyRecovery(data, [exam], now, [
    moves[0],
    { ...moves[1], to: future },
  ]);
  assert.equal(adjusted.tasks[0].generatedPlan?.userScheduled, true);
  assert.equal(adjusted.tasks[1].scheduledFor, future);
  const replanned = applyStudyPlan(
    adjusted,
    proposeStudyPlan(adjusted, [exam], today),
    [exam],
    today,
  );
  assert.deepEqual(replanned.tasks.slice(0, 2), adjusted.tasks);
  assert.equal(
    replanned.tasks.filter(
      (t) => t.generatedPlan?.assignmentId === assignmentId,
    ).length,
    1,
  );
  assert.equal(exam.startsAt, "2026-12-21T15:30:00");
});

test("lesson and revision tasks survive backups, reject duplicate links, and complete only on answered skills", () => {
  const lesson = task("lesson", {
    studyLink: { kind: "lesson", id: "grammar-subject-verb" },
  });
  const revision = task("revision", {
    studyLink: { kind: "revision", id: "linear-one" },
  });
  const data = insertStudyTask(insertStudyTask(emptyData(), lesson), revision);
  assert.equal(
    insertStudyTask(data, { ...lesson, id: "duplicate", scheduledFor: future }),
    data,
  );
  const personal = insertStudyTask(data, task("personal"));
  assert.equal(
    insertStudyTask(personal, task("other", { title: "  PERSONAL   task " })),
    personal,
  );
  assert.deepEqual(parseImport(data).tasks, data.tasks);
  assert.equal(
    parseImport({
      ...data,
      tasks: [task("bad", { studyLink: { kind: "revision", id: "other" } })],
    }).tasks[0].studyLink,
    undefined,
  );
  const record = {
    date: now.toISOString(),
    review: [
      {
        id: "studio-math-001",
        section: "math",
        category: "Algebra",
        selected: -1,
      },
    ],
  } as PracticeRecord;
  assert.equal(completeScheduledRevisions(data.tasks, record)[0].done, false);
  record.review![0].selected = 1;
  const done = completeScheduledRevisions(data.tasks, record);
  assert.equal(done[0].done, true);
  assert.equal(done[1].done, false);
  assert.equal(
    completeScheduledRevisions(
      [{ ...revision, scheduledFor: future }],
      record,
    )[0].done,
    false,
  );
});

test("daily alternatives include the upcoming classroom exam and subtract occupied minutes", () => {
  const data = emptyData();
  data.tasks = [task("today", { scheduledFor: today })];
  const event: StudyCommitment = {
    ...exam,
    id: "event",
    source: "event",
    status: "scheduled",
    startsAt: today + "T16:00:00",
    endsAt: today + "T16:10:00",
  };
  const priority = dailyPriority(data, [event], now);
  assert.equal(priority.minutes, 5);
  assert.equal(priority.choices[0].commitment?.id, event.id);
  assert.match(
    priority.choices.find((c) => c.action === "focus")!.reason,
    /5-minute/,
  );
  assert.equal(
    recoveryPreview(
      { ...data, tasks: [...data.tasks, task("missed")] },
      [event],
      now,
    )[0].move.to,
    future,
  );
});

test("missed sessions with the same title cannot stack on one day", () => {
  const data = emptyData();
  data.tasks = [
    task("first"),
    task("second", { title: "FIRST    Task", scheduledFor: "2026-12-19" }),
  ];
  const suggestions = recoveryPreview(data, [], now).map((item) => item.move);
  assert.deepEqual(
    suggestions.map((m) => m.to),
    [today, future],
  );
  assert.throws(
    () =>
      applyRecovery(
        data,
        [],
        now,
        suggestions.map((m) => ({ ...m, to: today })),
      ),
    /already scheduled/,
  );
});
