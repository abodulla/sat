import test from "node:test";
import assert from "node:assert/strict";
import { book } from "../lib/domain/teaching.ts";
import type { Classroom } from "../lib/academy.ts";
import {
  centerRoomSummary,
  centerReportCsv,
  centerScheduleEntries,
  centerScheduleIcs,
  parentAssignmentSummaries,
  parentClassroomUpdates,
} from "../lib/domain/consent-summaries.ts";
import {
  parentProgressSummary,
  consentReminderAvailableAt,
  reserveConsentReminder,
  updateAssignmentSharing,
  type ConsentRecord,
} from "../lib/domain/consent-links.ts";

test("parent progress includes completed exam totals without exposing exam reviews", () => {
  const exam = {
    id: "exam-a",
    completedAt: "2026-12-05T10:00:00Z",
    correct: 70,
    total: 98,
    privateReview: "PRIVATE_ANSWER",
  };
  const summary = parentProgressSummary({
    target: 1400,
    tests: [],
    practices: [],
    tasks: [],
    mockExams: [exam, exam, { ...exam, id: "bad", correct: 999 }],
  });
  assert.equal(summary.completedExams, 1);
  assert.equal(summary.examQuestionsAttempted, 98);
  assert.equal(summary.examAccuracy, 71);
  assert.equal(summary.latestExam?.correct, 70);
  assert.equal(summary.practiceSessions, 0);
  assert.doesNotMatch(JSON.stringify(summary), /PRIVATE_ANSWER|privateReview/);
});

const pending: ConsentRecord = {
  actorId: "parent",
  status: "pending",
  requestedAt: "2026-12-05T10:00:00Z",
  updatedAt: "2026-12-05T10:00:00Z",
};
test("consent reminders preserve decisions, enforce a cooldown and work with legacy records", () => {
  assert.equal(consentReminderAvailableAt(pending), "2026-12-05T10:01:00.000Z");
  assert.throws(
    () => reserveConsentReminder(pending, "2026-12-05T10:00:59Z"),
    /one minute/,
  );
  const reminder = reserveConsentReminder(pending, "2026-12-05T10:01:00Z");
  assert.equal(reminder.status, "pending");
  assert.equal(reminder.requestedAt, pending.requestedAt);
  assert.equal(reminder.updatedAt, pending.updatedAt);
  assert.equal(reminder.lastEmailAttemptAt, "2026-12-05T10:01:00.000Z");
  assert.throws(
    () => reserveConsentReminder(reminder, "2026-12-05T10:01:01Z"),
    /one minute/,
  );
  for (const status of [
    "approved",
    "declined",
    "revoked",
    "withdrawn",
  ] as const)
    assert.throws(
      () =>
        reserveConsentReminder({ ...pending, status }, "2026-12-05T11:00:00Z"),
      /Only pending/,
    );
});

test("assignment permission never approves or revives a connection", () => {
  for (const status of ["pending", "declined", "revoked", "withdrawn"] as const)
    assert.throws(
      () =>
        updateAssignmentSharing(
          { ...pending, status },
          true,
          "2026-12-05T11:00:00Z",
        ),
      /Approve/,
    );
  const legacy = { ...pending, status: "approved" as const };
  assert.equal(legacy.shareAssignments, undefined);
  const shared = updateAssignmentSharing(legacy, true, "2026-12-05T11:00:00Z");
  assert.equal(shared.shareAssignments, true);
  assert.equal(shared.status, "approved");
  assert.equal(
    updateAssignmentSharing(shared, false, "2026-12-05T11:01:00Z")
      .shareAssignments,
    false,
  );
});

function room(): Classroom {
  return {
    id: "room-a",
    name: "SAT Algebra",
    description: "PRIVATE_CLASS_DESCRIPTION",
    teacherId: "teacher",
    teacherName: "Teacher",
    code: "PRIVATE_JOIN_CODE",
    createdAt: "2026-11-01T00:00:00Z",
    members: [
      { id: "child", name: "Own learner", joinedAt: "2026-11-01" },
      { id: "other", name: "OTHER_STUDENT_NAME", joinedAt: "2026-11-01" },
    ],
    assignments: [
      {
        id: "quiz-a",
        title: "Algebra quiz",
        description: "PRIVATE_INSTRUCTIONS",
        kind: "quiz",
        section: "math",
        difficulty: "all",
        questionIds: ["secret-q"],
        customQuestions: [],
        durationMinutes: 20,
        dueAt: "2026-12-01T12:00:00Z",
        createdAt: "2026-11-30",
        materialsDeclaration: "original",
      },
      {
        id: "quiz-b",
        title: "Equations",
        description: "PRIVATE_INSTRUCTIONS",
        kind: "assignment",
        section: "math",
        difficulty: "all",
        questionIds: ["secret-q"],
        customQuestions: [],
        durationMinutes: 20,
        dueAt: "2026-12-03T12:00:00Z",
        createdAt: "2026-11-30",
        materialsDeclaration: "original",
      },
      {
        id: "quiz-c",
        title: "Reading",
        description: "PRIVATE_INSTRUCTIONS",
        kind: "assignment",
        section: "rw",
        difficulty: "all",
        questionIds: ["secret-q"],
        customQuestions: [],
        durationMinutes: 20,
        dueAt: null,
        createdAt: "2026-11-30",
        materialsDeclaration: "original",
      },
    ],
    submissions: [
      {
        id: "submission-old",
        assignmentId: "quiz-a",
        studentId: "child",
        studentName: "Own learner",
        submittedAt: "2026-12-01T09:00:00Z",
        startedAt: "2026-12-01T08:50:00Z",
        seconds: 600,
        correct: 1,
        total: 4,
        review: [],
        optInLeaderboard: false,
        alias: "private",
        teacherFeedback: "PRIVATE_TEACHER_NOTES",
      },
      {
        id: "submission-new",
        assignmentId: "quiz-a",
        studentId: "child",
        studentName: "Own learner",
        submittedAt: "2026-12-01T12:00:00+02:00",
        startedAt: "2026-12-01T09:50:00Z",
        seconds: 600,
        correct: 3,
        total: 4,
        review: [],
        optInLeaderboard: false,
        alias: "private",
        teacherFeedback: "PRIVATE_TEACHER_NOTES",
      },
      {
        id: "other-result",
        assignmentId: "quiz-b",
        studentId: "other",
        studentName: "OTHER_STUDENT_NAME",
        submittedAt: "2026-12-01T09:00:00Z",
        startedAt: "2026-12-01T08:50:00Z",
        seconds: 600,
        correct: 4,
        total: 4,
        review: [],
        optInLeaderboard: false,
        alias: "private",
      },
    ],
    events: [
      {
        id: "lesson",
        title: "Equations, practice; review\nNew line",
        description: "PRIVATE_EVENT_NOTES",
        kind: "lesson",
        startsAt: "2026-12-06T18:00:00+02:00",
        endsAt: "2026-12-06T19:00:00+02:00",
        createdAt: "2026-12-01T00:00:00Z",
        createdBy: "teacher",
      },
      {
        id: "deadline",
        title: "Homework due",
        description: "PRIVATE_EVENT_NOTES",
        kind: "deadline",
        startsAt: "2026-12-07T18:00:00Z",
        endsAt: null,
        createdAt: "2026-12-01T00:00:00Z",
        createdBy: "teacher",
      },
    ],
    attendance: [
      {
        studentId: "child",
        date: "2026-12-01",
        status: "absent",
        note: "PRIVATE_ATTENDANCE_NOTE",
        updatedAt: "2026-12-01T09:00:00Z",
      },
      {
        studentId: "child",
        date: "2026-12-01",
        status: "late",
        note: "PRIVATE_ATTENDANCE_NOTE",
        updatedAt: "2026-12-01T10:00:00Z",
      },
      {
        studentId: "other",
        date: "2026-12-01",
        status: "present",
        note: "PRIVATE_ATTENDANCE_NOTE",
        updatedAt: "2026-12-01T10:00:00Z",
      },
      {
        studentId: "removed",
        date: "2026-12-01",
        status: "absent",
        note: "PRIVATE_ATTENDANCE_NOTE",
        updatedAt: "2026-12-01T10:00:00Z",
      },
    ],
  };
}

test("parent assignment projection uses the approved child's latest valid submission and excludes private fields", () => {
  const results = parentAssignmentSummaries(
    [room()],
    "child",
    Date.parse("2026-12-05T12:00:00Z"),
  );
  assert.equal(results.length, 3);
  assert.equal(
    results.find((item) => item.assignmentId === "quiz-a")?.accuracy,
    75,
  );
  assert.equal(
    results.find((item) => item.assignmentId === "quiz-b")?.status,
    "overdue",
  );
  assert.equal(
    results.find((item) => item.assignmentId === "quiz-b")?.correct,
    null,
  );
  assert.equal(
    results.find((item) => item.assignmentId === "quiz-c")?.status,
    "pending",
  );
  assert.equal(results[0].status, "overdue");
  assert.doesNotMatch(
    JSON.stringify(results),
    /PRIVATE_|OTHER_STUDENT_NAME|secret-q|teacherFeedback|review|questionIds/,
  );
  assert.deepEqual(parentAssignmentSummaries([room()], "not-enrolled"), []);
});

test("parent projection ignores malformed, orphaned and other-student grades", () => {
  const classroom = room();
  classroom.submissions.push({
    ...classroom.submissions[0],
    id: "bad",
    submittedAt: "2099-01-01",
    correct: 99,
  });
  classroom.submissions.push({
    ...classroom.submissions[0],
    assignmentId: "removed-activity",
  });
  const result = parentAssignmentSummaries([classroom], "child");
  assert.equal(result.length, 3);
  assert.equal(
    result.find((item) => item.assignmentId === "quiz-a")?.correct,
    3,
  );
});

test("center aggregate deduplicates submissions and attendance without identifying learners", () => {
  const result = centerRoomSummary(room(), "Instructor");
  assert.equal(result.students, 2);
  assert.equal(result.submissions, 2);
  assert.deepEqual(result.attendance, {
    recorded: 2,
    present: 1,
    late: 1,
    absent: 0,
    excused: 0,
  });
  assert.equal(result.events[0].endsAt, "2026-12-06T19:00:00+02:00");
  assert.doesNotMatch(
    JSON.stringify(result),
    /PRIVATE_|OTHER_STUDENT_NAME|Own learner|studentId|teacherFeedback|correct|questionIds/,
  );
});

test("center CSV neutralizes formulas and exports only aggregate columns", () => {
  const summary = centerRoomSummary(room(), '=HYPERLINK("malicious")');
  const csv = centerReportCsv([summary]);
  assert.match(csv, /'=HYPERLINK/);
  assert.match(csv, /Attendance marks/);
  assert.doesNotMatch(
    csv,
    /PRIVATE_|OTHER_STUDENT_NAME|Own learner|Question|Grade/,
  );
});

test("center schedule filters actual times and keeps sessions distinct from deadlines", () => {
  const summary = centerRoomSummary(room(), "Instructor");
  const entries = centerScheduleEntries(
    [summary],
    { sessionsOnly: true, period: "upcoming" },
    Date.parse("2026-12-06T16:30:00Z"),
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].id, "lesson");
  assert.equal(
    centerScheduleEntries(
      [summary],
      { period: "past" },
      Date.parse("2026-12-06T17:30:00Z"),
    ).length,
    1,
  );
  assert.deepEqual(
    centerScheduleEntries([summary], { roomId: "another-class" }),
    [],
  );
});

test("calendar export uses UTC, escapes content and folds Unicode safely", () => {
  const entries = centerScheduleEntries(
    [centerRoomSummary(room(), "Instructor")],
    { sessionsOnly: true },
  );
  entries[0].title += "学".repeat(70) + "\nBEGIN:VEVENT";
  const ics = centerScheduleIcs(entries, new Date("2026-12-05T12:00:00Z"));
  assert.match(ics, /DTSTART:20261206T160000Z/);
  assert.match(ics, /DTEND:20261206T170000Z/);
  assert.equal((ics.match(/\r\nBEGIN:VEVENT\r\n/g) ?? []).length, 1);
  assert.match(ics, /Equations\\, practice\\; review\\nNew line/);
  assert.doesNotMatch(ics, /PRIVATE_EVENT_NOTES/);
  for (const line of ics.split("\r\n"))
    assert.ok(new TextEncoder().encode(line).length <= 75);
});

test("guardian sees only the linked learner's deadline, without the extension roster", () => {
  const classroom = room();
  const activity = classroom.assignments[0];
  activity.extensions = { child: "2026-12-04T12:00:00.000Z" };
  const due = (id: string) => parentAssignmentSummaries([classroom],id)
    .find(item => item.assignmentId === activity.id);
  assert.equal(due("child")?.dueAt,activity.extensions.child);
  assert.equal(due("other")?.dueAt,"2026-12-01T12:00:00.000Z");
  assert.ok(!JSON.stringify(due("other")).includes("extensions"));
});

test("guardian sees the effective deadline and submission but no results before release", () => {
  const classroom = room();
  const release = "2026-12-04T12:00:00.000Z";
  const due = "2026-12-03T12:00:00.000Z";
  Object.assign(classroom.assignments[0], {
    withholdSolutions: true,
    releaseAt: release,
    extensions: { child: due },
  });
  book(classroom).summaries["submission-new"] = "Check the graph.";
  const summary = (at: number) => parentAssignmentSummaries([classroom], "child", at)
    .find((row) => row.assignmentId === "quiz-a")!;
  const pending = summary(Date.parse(release) - 1);
  assert.equal(pending.status, "submitted");
  assert.equal(pending.dueAt, due);
  assert.ok(pending.extended && pending.submittedAt);
  assert.deepEqual([pending.correct, pending.accuracy, pending.total], [null, null, null]);
  assert.equal(pending.summary, undefined);
  assert.equal(summary(Date.parse(release)).accuracy, 75);
  assert.equal(summary(Date.parse(release)).summary, "Check the graph.");
});

test("a notice title cannot confer calendar sharing or bypass the guardian audience", () => {
  const classroom = room();
  const when = "2026-12-01T00:00:00Z";
  const post = { when, title: "Session cancelled", body: "Class only" };
  book(classroom).posts.push(
    { ...post, id: "unmarked" },
    { ...post, id: "calendar", body: "Date change", sessionUpdate: true },
    { ...post, id: "other", student: "other" },
    { ...post, id: "mine", student: "child" },
    { ...post, id: "later", student: "child", when: "2026-12-02T00:00:00Z" },
  );
  const updates = (calendar: boolean, assignments: boolean, learner = "child") =>
    parentClassroomUpdates([classroom], learner,
      { calendar, assignments, attendance: false }, Date.parse(when)).map((u) => u.id);
  assert.deepEqual(updates(true, false), ["calendar"]);
  assert.deepEqual(updates(false, true), ["mine"]);
  assert.deepEqual(updates(false, false), []);
  assert.deepEqual(updates(true, true, "outsider"), []);
});
