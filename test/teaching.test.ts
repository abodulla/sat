import test from "node:test";
import assert from "node:assert/strict";
import type { Classroom } from "../lib/academy.ts";
import { amend } from "../lib/domain/lesson-actions.ts";
import {
  audience,
  assignedQuestionIds,
  book,
  followUpRules,
  forLearner,
  held,
  importPreview,
  logMark,
  moveGroup,
  sanitizedFeedback,
  workState,
} from "../lib/domain/teaching.ts";
import { buildGradebook, gradebookCsv } from "../lib/domain/gradebook.ts";
import { teacherIntelligence } from "../lib/domain/teacher-intelligence.ts";
import {
  allocate,
  currentCover,
  program,
  type ExamPlan,
} from "../lib/domain/academic-calendar.ts";
import {
  changeRooms,
  type SiteCalendar,
} from "../lib/domain/room-reservations.ts";
import {
  projectDuties,
  type ManagedClassroomView,
} from "../lib/domain/center-management.ts";

const past = "2025-12-01T00:00:00.000Z",
  future = "2040-01-01T00:00:00.000Z";
const members = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Bo" },
];
function room() {
  const c = {
    teacherId: "t",
    members,
    assignments: [
      {
        id: "q",
        title: "Quiz",
        dueAt: past,
        extensions: { a: future },
        durationMinutes: 20,
        questionIds: ["1"],
        rules: {
          recipients: ["a"],
          alternate: ["2"],
          forms: { a: "B" },
          extra: { a: 5 },
          attempts: 2,
        },
      },
    ],
    submissions: [
      {
        id: "s",
        assignmentId: "q",
        studentId: "a",
        correct: 0,
        total: 1,
        submittedAt: "2026-01-01T00:00:00.000Z",
        review: [
          {
            id: "2",
            options: ["one", "two"],
            correct: 0,
            selected: 1,
            isCorrect: false,
          },
        ],
      },
    ],
  } as unknown as Classroom;
  book(c).groups = [
    { name: "One", slot: future, id: "x", capacity: 2, members: ["a"] },
    { name: "Two", slot: future, id: "y", capacity: 2, members: ["a", "b"] },
  ];
  return c;
}
test("overlapping audiences are frozen and personalized once", () => {
  const r = room(),
    a = r.assignments[0];
  assert.deepEqual(audience(r, ["x", "y"], ["a"], true), ["a", "b"]);
  assert.throws(() => audience(r, ["x"], ["removed"], false));
  const mine = forLearner(a, "a");
  assert.equal(mine.dueAt, future);
  assert.equal(mine.durationMinutes, 25);
  assert.deepEqual(mine.questionIds, ["2"]);
  assert.throws(() => forLearner(a, "b"));
  assert.equal(a.durationMinutes, 20);
});
test("follow-ups preserve only enrolled, non-excused recipients and their extra time", () => {
  const r = room();
  const a = r.assignments[0];
  const rules = a.rules!;
  rules.recipients!.push("b", "former");
  rules.decisions = { b: "excused" };
  rules.extra!.former = 15;
  rules.retry = { a: 1 };
  assert.deepEqual(assignedQuestionIds(a), ["1", "2"]);
  assert.deepEqual(followUpRules(r, a), {
    recipients: ["a"],
    extra: { a: 5 },
  });
  r.members = r.members.filter((m) => m.id !== "a");
  assert.deepEqual(followUpRules(r, a), { recipients: [], extra: {} });
  assert.deepEqual(rules.recipients, ["a", "b", "former"]);
});
test("waiting list classifies existing, duplicate and unconfirmed rows", () => {
  assert.deepEqual(
    importPreview(
      "a,Ana\nb,Bo\nb,Bo\nc,Missing",
      members.slice(0, 1),
      members.slice(1),
    ).map((x) => x.status),
    ["Already enrolled", "Ready", "Duplicate", "Invalid or unconfirmed"],
  );
});
test("transfers recheck capacity and keep submitted work and form", () => {
  const r = room();
  book(r).groups[0].capacity = 1;
  assert.throws(() => moveGroup(r, "b", "x"));
  book(r).groups[0].capacity = 2;
  moveGroup(r, "b", "x");
  assert.deepEqual(
    r.submissions.map((s) => s.id),
    ["s"],
  );
  assert.equal(forLearner(r.assignments[0], "a").questionIds[0], "2");
});
test("grades, insights and CSV preserve zero while ignoring unassigned or excused work", () => {
  const r = room();
  assert.equal(buildGradebook(r).length, 1);
  assert.equal(buildGradebook(r)[0].correct, 0);
  assert.equal(
    teacherIntelligence(r).students.find((x) => x.id === "b")?.assigned,
    0,
  );
  for (const state of [
    "excused",
    "incomplete",
    "ungraded",
    "missing",
  ] as const) {
    amend(r, "t", "teacher", {
      action: "status",
      student: "a",
      assignment: "q",
      state,
      reason: "Reviewed by instructor",
    });
    const rows = buildGradebook(r, { status: state });
    assert.equal(rows[0].correct, null);
    assert.ok(gradebookCsv(rows).includes(state));
  }
  assert.equal(book(r).changes.length, 4);
});
test("saved work, late work and manual changes have distinct states", () => {
  const r = room(),
    a = r.assignments[0];
  assert.equal(workState(a, "b", r.submissions[0]), "late");
  a.rules!.active = { a: true };
  assert.equal(workState(a, "a"), "saved");
  assert.throws(() =>
    amend(r, "t", "teacher", { action: "score", submission: "s", correct: 1 }),
  );
  assert.throws(() =>
    amend(r, "a", "student", {
      action: "score",
      submission: "s",
      correct: 1,
      reason: "Invalid request",
    }),
  );
});
test("a changed key needs explicit review and a reason", () => {
  const r = room(),
    command = {
      action: "regrade",
      assignment: "q",
      question: "2",
      index: 1,
      reason: "Second choice verified",
    };
  assert.throws(() => amend(r, "t", "teacher", command));
  amend(r, "t", "teacher", { ...command, confirm: true });
  assert.equal(r.submissions[0].correct, 1);
  assert.equal(book(r).changes[0].before, "0");
  assert.equal(r.assignments[0].rules?.revisedKeys?.["2"], 1);
});
test("next attempt archives the previous result and disallows another retry", () => {
  const r = room(),
    retry = () =>
      amend(r, "a", "student", { action: "retry", assignment: "q" });
  retry();
  assert.equal(book(r).oldAttempts[0].id, "s");
  assert.equal(r.submissions.length, 0);
  r.submissions = [{ ...book(r).oldAttempts[0], id: "second" }];
  assert.throws(retry);
});
test("held feedback and sanitized multilingual templates", () => {
  const r = room(),
    a = r.assignments[0];
  a.withholdSolutions = true;
  a.releaseAt = future;
  assert.ok(held(a));
  assert.equal(held(a, Date.parse(future)), false);
  const msg = sanitizedFeedback(
    "Ana, review 01234567890 and user@example.test. راجع الميل",
    ["Ana"],
  );
  assert.doesNotMatch(msg, /Ana|01234|@/);
  assert.match(msg, /الميل/);
  amend(r, "t", "teacher", { action: "draft", submission: "s", text: msg });
  assert.throws(() =>
    amend(r, "t", "teacher", {
      action: "release",
      submission: "s",
      confirm: true,
    }),
  );
  assert.equal(r.submissions[0].teacherFeedback, undefined);
});
test("attendance corrections require reasons, ignore retries and restrict the register date", () => {
  const r = room(),
    date = "2026-12-01";
  r.attendance = [
    {
      studentId: "a",
      date,
      status: "present",
      updatedAt: past,
      note: "private",
    },
  ];
  assert.throws(() => logMark(r, "t", "a", date, "late", ""));
  logMark(r, "t", "a", date, "late", "Arrival verified", "present");
  r.attendance[0].status = "late";
  logMark(r, "t", "a", date, "late", "Arrival verified", "present");
  assert.equal(book(r).updates.length, 1);
  const projection = projectDuties(
    { attendance: [{ date }, { date: "2026-11-30" }] } as ManagedClassroomView,
    ["attendance"],
    date,
  );
  assert.deepEqual(projection.attendance, [{ date }]);
});
const venue = "1aaaaaaa-1111-4111-8111-111111111111";
function site(): SiteCalendar {
  return {
    branches: [
      { id: "east", location: "Campus", name: "East", classIds: ["class"] },
    ],
    rooms: [
      {
        id: venue,
        name: "Lab",
        capacity: 2,
        equipment: "",
        accessible: true,
        location: "Campus",
      },
    ],
    bookings: [],
  };
}
test("lesson handoff is invalid after expiry, reassignment or withdrawal", () => {
  const s = site(),
    p = program(s);
  p.slots.push({
    id: "slot",
    teacher: "t",
    branch: "east",
    start: 1,
    end: 8,
    register: true,
    name: "Teacher",
    subject: "Math",
    consent: "active",
  });
  const c = {
    id: "d",
    slot: "slot",
    teacher: "t",
    classId: "class",
    event: "e",
    from: 2,
    until: 7,
    ownerConsent: "yes",
    management: "active",
  };
  assert.ok(currentCover(s, c, "t", 2));
  assert.ok(!currentCover(s, c, "t", 7));
  assert.ok(!currentCover(s, c, "other", 5));
  s.placements = { class: "new" };
  assert.ok(!currentCover(s, c, "t", 3));
  p.slots = [];
  assert.ok(!currentCover(s, c, "t", 4));
});
test("accessible seats block duplicate booking through extra time without changing the shared exam", () => {
  const s = site(),
    e = {
      start: 2000,
      end: 5000,
      release: 7000,
      accepted: ["class"],
      approvals: ["a", "b"],
      seats: [],
    } as unknown as ExamPlan;
  program(s).exams.push(e);
  const seat = () => allocate(s, e, "class", venue, ["a", "b"], ["b"], 1, 6000);
  s.rooms[0].accessible = false;
  assert.throws(seat);
  s.rooms[0].accessible = true;
  seat();
  assert.equal(e.end, 5000);
  assert.equal(s.bookings[0].end, 6000);
  assert.equal(e.seats[0].member, "b");
  assert.throws(seat);
  assert.throws(() =>
    changeRooms(s, { action: "cancel", id: s.bookings[0].id }, 2),
  );
  assert.equal(e.seats.length, 2);
});
