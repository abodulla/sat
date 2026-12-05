import test from "node:test";
import assert from "node:assert/strict";
import { emptyData } from "../lib/domain/workspace.ts";
import { parseImport } from "../lib/domain/backups.ts";
import {
  normalizeStudyPreferences,
  normalizeTaskSchedule,
  studyPreferences,
} from "../lib/domain/study.ts";
import {
  applyStudyPlan,
  proposeStudyPlan,
  studyPlanChanges,
  studyPlanIsApplied,
  studyPlanSourceRevision,
} from "../lib/domain/study-planning.ts";
import {
  classroomStudyCommitments,
  commitmentOccursOnDate,
  type StudyCommitment,
} from "../lib/domain/study-commitments.ts";
import type { Data, StudyTask } from "../lib/domain/types.ts";

const today = "2026-12-07"; // Monday; date calculations use local calendar dates.
const now = new Date(2026, 11, 7, 9).toISOString();
const roomId = "11111111-1111-4111-8111-111111111111";
const assignmentId = "22222222-2222-4222-8222-222222222222";
const revision = "plan-v1-1234567890abcdef";
const localTime = (day: number, hour: number, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();

function workspace(minutes = 60): Data {
  return {
    ...emptyData(),
    studyPreferences: { weekdayMinutes: Array(7).fill(minutes) },
  };
}
function task(id: string, overrides: Partial<StudyTask> = {}): StudyTask {
  return {
    id,
    title: "Personal study task",
    category: "General",
    done: false,
    createdAt: now,
    scheduledFor: today,
    estimatedMinutes: 20,
    ...overrides,
  };
}
function assignment(overrides: Partial<StudyCommitment> = {}): StudyCommitment {
  return {
    id: assignmentId,
    roomId,
    roomName: "Math classroom",
    title: "Algebra quiz",
    source: "assignment",
    kind: "quiz",
    startsAt: localTime(8, 17),
    endsAt: null,
    durationMinutes: 30,
    status: "open",
    ...overrides,
  };
}
function lesson(overrides: Partial<StudyCommitment> = {}): StudyCommitment {
  return {
    id: "lesson-1",
    roomId,
    roomName: "Math classroom",
    title: "Tutoring session",
    source: "event",
    kind: "lesson",
    startsAt: localTime(7, 12),
    endsAt: localTime(7, 12, 30),
    durationMinutes: 30,
    status: "scheduled",
    ...overrides,
  };
}

test("study availability and planner ownership survive backup normalization without enabling malformed metadata", () => {
  const data = workspace();
  data.studyPreferences = {
    weekdayMinutes: [0, 90, 45, 60, 30, 0, 120],
    targetDate: "2027-03-06",
  };
  data.tasks = [
    task("generated", {
      generatedPlan: {
        key: `assignment:${roomId}:${assignmentId}`,
        kind: "assignment",
        sourceRevision: revision,
        roomId,
        assignmentId,
        userScheduled: true,
      },
    }),
  ];
  const restored = parseImport(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(restored.studyPreferences, data.studyPreferences);
  assert.deepEqual(restored.tasks, data.tasks);
  assert.deepEqual(
    studyPreferences({ studyGoalMinutes: 45 }).weekdayMinutes,
    Array(7).fill(45),
  );
  for (const value of [
    null,
    {},
    { weekdayMinutes: Array(6).fill(30) },
    { weekdayMinutes: [0, 0, 0, 0, 0, 0, 241] },
    { weekdayMinutes: Array(7).fill(1.5) },
    { weekdayMinutes: Array(7).fill(30), targetDate: "2026-02-30" },
  ])
    assert.equal(normalizeStudyPreferences(value), undefined);
  assert.equal(
    normalizeTaskSchedule({
      generatedPlan: {
        key: "__proto__",
        sourceRevision: "untrusted",
        kind: "practice",
      },
    }).generatedPlan,
    undefined,
  );
  assert.equal(
    normalizeTaskSchedule({
      generatedPlan: {
        key: "assignment:test",
        sourceRevision: revision,
        kind: "assignment",
      },
    }).generatedPlan,
    undefined,
  );
});

test("classroom projection retains real deadlines and own submission status while excluding answer content", () => {
  const ownSubmission = { assignmentId: "submitted", answers: { secret: 2 } };
  const items = classroomStudyCommitments(
    [
      {
        id: roomId,
        name: "Math classroom",
        assignments: [
          {
            id: "open",
            title: "Open quiz",
            kind: "quiz",
            dueAt: localTime(8, 15),
            durationMinutes: 25,
          },
          {
            id: "submitted",
            title: "Completed",
            kind: "assignment",
            dueAt: localTime(6, 15),
            durationMinutes: 30,
          },
          {
            id: "closed",
            title: "Past deadline",
            kind: "exam",
            dueAt: localTime(6, 15),
            durationMinutes: 60,
          },
          {
            id: "undated",
            title: "No deadline",
            kind: "assignment",
            dueAt: null,
            durationMinutes: 30,
          },
        ],
        submissions: [ownSubmission],
        events: [
          {
            id: "session",
            title: "Evening lesson",
            description: "Class details",
            kind: "lesson",
            startsAt: localTime(7, 23, 30),
            endsAt: localTime(8, 0, 30),
            createdAt: now,
            createdBy: "teacher",
          },
        ],
      },
    ],
    now,
  );
  assert.deepEqual(
    Object.fromEntries(
      items
        .filter((item) => item.source === "assignment")
        .map((item) => [item.id, item.status]),
    ),
    { closed: "closed", submitted: "submitted", open: "open", undated: "open" },
  );
  const event = items.find((item) => item.id === "session")!;
  assert.equal(event.durationMinutes, 60);
  assert.equal(commitmentOccursOnDate(event, today), true);
  assert.equal(commitmentOccursOnDate(event, "2026-12-08"), true);
  assert.equal(commitmentOccursOnDate(event, "2026-12-09"), false);
  assert.equal(
    commitmentOccursOnDate(assignment({ startsAt: null }), today),
    false,
  );
  assert.ok(!JSON.stringify(items).includes("secret"));
  assert.ok(!JSON.stringify(items).includes("answers"));
});

test("a proposed week reserves personal tasks, completed practice, and lessons without exceeding availability or a target date", () => {
  const data = workspace();
  data.studyPreferences = {
    weekdayMinutes: [0, 60, 60, 60, 60, 0, 0],
    targetDate: "2026-12-10",
  };
  data.tasks = [
    task("manual", { estimatedMinutes: 10 }),
    task("done", { done: true, estimatedMinutes: 15 }),
  ];
  data.practices = [
    {
      id: "practice",
      date: localTime(7, 8),
      section: "math",
      category: "Algebra",
      correct: 1,
      total: 1,
      seconds: 1200,
      answers: {},
      questionIds: [],
      categoryStats: { Algebra: { correct: 1, total: 1 } },
    },
  ];
  const proposal = proposeStudyPlan(data, [lesson()], today);
  assert.equal(
    proposal.days[0].reserved,
    60,
    "Practice and matching completed task time are not both added.",
  );
  assert.equal(
    proposal.tasks.filter((item) => item.scheduledFor === today).length,
    0,
  );
  assert.deepEqual(
    proposal.days.map((day) => day.date),
    [today, "2026-12-08", "2026-12-09"],
  );
  for (const day of proposal.days)
    assert.ok(day.proposed <= Math.max(0, day.available - day.reserved));
  assert.ok(proposal.tasks.every((item) => item.scheduledFor < "2026-12-10"));
  assert.equal(data.tasks.length, 2, "Preview must not schedule anything.");
});

test("coursework is allocated before its deadline and unschedulable work is surfaced instead of overbooking", () => {
  const data = workspace(30);
  data.studyPreferences!.weekdayMinutes[1] = 0;
  const short = assignment({ startsAt: localTime(8, 17) });
  const long = assignment({
    id: "long",
    title: "Long assessment",
    durationMinutes: 90,
  });
  const proposal = proposeStudyPlan(
    data,
    [long, short, assignment({ id: "already-done", status: "submitted" })],
    today,
  );
  const scheduled = proposal.tasks.find((item) => item.kind === "assignment")!;
  assert.equal(scheduled.assignmentId, assignmentId);
  assert.equal(scheduled.scheduledFor, "2026-12-08");
  assert.equal(scheduled.roomId, roomId);
  assert.ok(!proposal.tasks.some((item) => item.scheduledFor === today));
  assert.ok(
    !proposal.tasks.some((item) => item.assignmentId === "already-done"),
  );
  assert.ok(
    proposal.warnings.some(
      (warning) =>
        warning.includes("Long assessment") &&
        warning.includes("No available study block"),
    ),
  );
});

test("exam-only mistakes and the latest recorded score guide practice without inventing a predicted score", () => {
  const data = workspace(30);
  data.target = 1400;
  data.tests = [
    {
      id: "older",
      date: "2026-12-01",
      rw: 600,
      math: 600,
      source: "Practice",
      notes: "",
      mistakes: {},
    },
    {
      id: "latest",
      date: "2026-12-06",
      rw: 700,
      math: 500,
      source: "Practice",
      notes: "",
      mistakes: {},
    },
  ];
  data.mockExams = [
    {
      id: "exam",
      startedAt: localTime(6, 10),
      completedAt: localTime(6, 11),
      seconds: 3600,
      correct: 0,
      total: 1,
      modules: [
        {
          index: 0,
          title: "Math",
          section: "math",
          correct: 0,
          total: 1,
          seconds: 3600,
          timedOut: false,
          review: [
            {
              id: "algebra",
              section: "math",
              category: "Algebra",
              passage: "",
              prompt: "Solve the equation.",
              options: ["1", "2", "3", "4"],
              selected: 0,
              correct: 1,
              isCorrect: false,
              explanation: "Use inverse operations.",
            },
          ],
        },
      ],
    },
  ];
  data.activeExam = {
    id: "active",
    accessToken: "private-token",
    answers: { activeQuestion: 2 },
    questionIndex: 0,
  };
  const proposal = proposeStudyPlan(data, [], today);
  assert.equal(proposal.tasks[0].category, "Algebra");
  assert.match(
    proposal.tasks[0].reason,
    /0% correct across 1 reviewed questions/,
  );
  assert.equal(proposal.recordedScore, 1200);
  assert.equal(proposal.scoreGap, 200);
  assert.equal("predictedScore" in proposal, false);
  assert.ok(!JSON.stringify(proposal).includes("private-token"));
  assert.ok(!JSON.stringify(proposal).includes("activeQuestion"));
});

test("applying a preview preserves manual, completed, and user-moved tasks and is idempotent", () => {
  const data = workspace();
  const manual = task("manual");
  const done = task("done", {
    done: true,
    generatedPlan: {
      key: `practice:${today}:0`,
      kind: "practice",
      sourceRevision: revision,
    },
  });
  const moved = task("moved", {
    scheduledFor: "2026-12-09",
    generatedPlan: {
      key: `practice:${today}:1`,
      kind: "practice",
      sourceRevision: revision,
      userScheduled: true,
    },
  });
  const outside = task("outside", {
    scheduledFor: "2027-01-01",
    generatedPlan: {
      key: "practice:2027-01-01:0",
      kind: "practice",
      sourceRevision: revision,
    },
  });
  const obsolete = task("obsolete", {
    generatedPlan: {
      key: "practice:obsolete",
      kind: "practice",
      sourceRevision: revision,
    },
  });
  data.tasks = [manual, done, moved, outside, obsolete];
  const proposal = proposeStudyPlan(data, [], today);
  const changes = studyPlanChanges(data, proposal);
  assert.equal(changes.removed, 1);
  assert.ok(
    !proposal.tasks.some(
      (item) =>
        item.key === done.generatedPlan!.key ||
        item.key === moved.generatedPlan!.key,
    ),
  );
  let index = 0;
  const applied = applyStudyPlan(
    data,
    proposal,
    [],
    today,
    now,
    () => `new-${++index}`,
  );
  for (const preserved of [manual, done, moved, outside])
    assert.deepEqual(
      applied.tasks.find((item) => item.id === preserved.id),
      preserved,
    );
  assert.ok(!applied.tasks.some((item) => item.id === "obsolete"));
  assert.equal(studyPlanIsApplied(applied, proposal), true);
  assert.equal(
    studyPlanSourceRevision(applied, [], today),
    proposal.sourceRevision,
  );
  assert.deepEqual(
    applyStudyPlan(applied, proposal, [], today, now, () => "unexpected"),
    applied,
  );
  assert.deepEqual(data.tasks, [manual, done, moved, outside, obsolete]);
});

test("an unfinished generated assignment from an earlier day moves once into the approved plan", () => {
  const data = workspace();
  data.tasks = [
    task("existing-assignment", {
      scheduledFor: "2026-12-06",
      generatedPlan: {
        key: `assignment:${roomId}:${assignmentId}`,
        kind: "assignment",
        sourceRevision: revision,
        roomId,
        assignmentId,
      },
    }),
  ];
  const commitments = [assignment()];
  const proposal = proposeStudyPlan(data, commitments, today);
  assert.equal(studyPlanChanges(data, proposal).updated, 1);
  const applied = applyStudyPlan(data, proposal, commitments, today);
  assert.equal(
    applied.tasks.filter((item) => item.id === "existing-assignment").length,
    1,
  );
  assert.equal(
    applied.tasks.find((item) => item.id === "existing-assignment")!
      .scheduledFor,
    today,
  );
});

test("new evidence, availability, manual changes, coursework, or elapsed study invalidate a previously approved preview", () => {
  const data = workspace();
  const proposal = proposeStudyPlan(data, [], today);
  const changed = [
    { ...data, target: data.target === 1400 ? 1410 : 1400 },
    { ...data, studyPreferences: { weekdayMinutes: Array(7).fill(45) } },
    { ...data, tasks: [task("new-manual")] },
    {
      ...data,
      practices: [
        {
          id: "new-evidence",
          date: localTime(7, 8),
          section: "math" as const,
          category: "Algebra",
          correct: 0,
          total: 1,
          seconds: 600,
          answers: {},
          questionIds: [],
          categoryStats: { Algebra: { correct: 0, total: 1 } },
        },
      ],
    },
  ];
  for (const next of changed)
    assert.throws(
      () => applyStudyPlan(next, proposal, [], today),
      /Preview the updated plan/,
    );
  assert.throws(
    () => applyStudyPlan(data, proposal, [assignment()], today),
    /Preview the updated plan/,
  );
  const withPractice = changed.at(-1)!;
  const withPracticeProposal = proposeStudyPlan(withPractice, [], today);
  const longerPractice = {
    ...withPractice,
    practices: withPractice.practices.map((item) => ({
      ...item,
      seconds: item.seconds + 600,
    })),
  };
  assert.throws(
    () => applyStudyPlan(longerPractice, withPracticeProposal, [], today),
    /Preview the updated plan/,
  );
});

test("zero availability and an arrived target date produce an honest empty preview", () => {
  const data = workspace(0);
  const empty = proposeStudyPlan(data, [], today);
  assert.deepEqual(empty.tasks, []);
  assert.ok(
    empty.warnings.some((item) => item.includes("No additional tasks fit")),
  );
  data.studyPreferences!.targetDate = today;
  const stopped = proposeStudyPlan(data, [], today);
  assert.deepEqual(stopped.days, []);
  assert.deepEqual(stopped.tasks, []);
  assert.ok(
    stopped.warnings.some((item) => item.includes("target date has arrived")),
  );
});
