import assert from "node:assert/strict";
import test from "node:test";
import { instructorTimetable } from "../lib/domain/instructor-overview.ts";
import {
  familyOverviewScope,
  learnerLabels,
  learnerAgenda,
  learnerSummary,
} from "../lib/domain/parent-overview.ts";
import {
  guardianPermissions,
  guardianScopes,
  privatePermissions,
} from "../lib/domain/consent-links.ts";
import type { ConsentLink } from "../features/connections/types.ts";
import type { Office } from "../lib/domain/family-meetings.ts";

const now = new Date(2026, 8, 15, 8).getTime();
test("learner picker shows email only for missing or ambiguous names", () => {
  const first = { ...learner, name: "Jordan" };
  const second = { ...learner, id: "second", email: "other@example.test" };
  assert.deepEqual(learnerLabels([first, second]), ["Jordan", second.email]);
  assert.deepEqual(learnerLabels([first, { ...second, name: " jordan " }]), [
    first.email + " · Jordan",
    second.email + " · jordan",
  ]);
});
const hour = (offset: number) => new Date(now + 3600000 * offset).toISOString();
const lesson = (id: string, offset: number, kind = "lesson") => ({
  id,
  title: id,
  kind,
  start: hour(offset),
  end: hour(offset + 1),
});
const own = {
  id: "room",
  name: "Algebra",
  role: "teacher",
  students: 10,
  assignments: 4,
} as const;

test("Next class excludes other teachers, finished sessions and deadlines, then orders today's remaining lessons", () => {
  const schedule = [
    { id: "other", role: "teacher", events: [lesson("other", 0)] },
    {
      id: own.id,
      role: "teacher",
      events: [
        lesson("tomorrow", 24),
        lesson("second", 2),
        lesson("done", -1),
        lesson("due", 0, "deadline"),
        lesson("first", 1),
      ],
    },
  ];
  const { next, later } = instructorTimetable([own], schedule, now);
  assert.equal(next?.event.id, "first");
  assert.deepEqual(
    later.map((entry) => entry.event.id),
    ["second"],
  );
  assert.equal(
    instructorTimetable([own], schedule, now + 5400000).next?.event.id,
    "first",
  );
  assert.equal(instructorTimetable([own], null, now).incomplete, true);
  assert.equal(instructorTimetable([], schedule, now).next, undefined);
  assert.equal(
    instructorTimetable([own], [{ ...schedule[1], role: "student" }], now).next,
    undefined,
  );
  assert.equal(
    instructorTimetable([own], [{ ...schedule[1], events: [] }], now)
      .incomplete,
    false,
  );
});

const learner: ConsentLink = {
  id: "learner",
  email: "learner@example.test",
  status: "approved",
  requestedAt: hour(-25),
  updatedAt: hour(-24),
  shareAssignments: true,
  progress: {
    target: 1450,
    latestScore: { date: "2026-09-13", score: 1340 },
    scoreHistory: [
      { date: "2026-09-13", score: 1340 },
      { date: "2026-09-10", score: 1370 },
    ],
    calendar: [],
    practiceWeek: {
      from: "2026-09-09",
      through: "2026-09-15",
      sessions: 2,
      questions: 12,
      minutes: 9,
    },
  },
  attendance: [{ roomName: "Math", date: "2026-09-12", status: "late" }],
  classDates: [{ startsAt: hour(2), title: "Live lesson", room: "Math" }],
  assignments: ["submitted", "pending"].map((status, i) => ({
    status: status as "submitted" | "pending",
    kind: "quiz",
    assignmentId: String(i),
    title: "Quiz " + i,
    roomName: "Math",
    roomId: "math",
    dueAt: hour(3),
    submittedAt: i ? null : hour(-5),
    summary: i ? "Never show" : "Released",
    correct: null,
    total: null,
    accuracy: null,
  })),
};
const offices: Office[] = [
  {
    name: "Math",
    teacher: "Teacher",
    id: "math",
    slots: [1, 4, 192].map((i) => ({
      roomId: "math",
      id: String(i),
      start: now + i * 3600000,
      end: now + (i + 1) * 3600000,
      revision: "v1",
      booked: i !== 4,
    })),
  },
];

test("Each guardian grant exposes only its own summary and never a meeting on its own", () => {
  for (const scope of guardianScopes) {
    const summary = learnerSummary({
      ...learner,
      permissions: { ...privatePermissions, [scope]: true },
    });
    assert.equal(summary.change, scope === "scores" ? -30 : undefined);
    assert.equal(summary.target, scope === "scores" ? 1450 : undefined);
    assert.equal(
      summary.activity?.sessions,
      scope === "activity" ? 2 : undefined,
    );
    assert.equal(
      summary.attendance?.length,
      scope === "attendance" ? 1 : undefined,
    );
    assert.equal(
      summary.note?.summary,
      scope === "assignments" ? "Released" : undefined,
    );
    assert.equal(
      summary.completed?.length,
      scope === "assignments" ? 1 : undefined,
    );
    assert.equal(summary.dates?.length, scope === "calendar" ? 1 : undefined);
    assert.equal(summary.meetings, false);
    assert.equal(
      learnerAgenda(summary, offices, now).some(
        (item) => item.title === "Family meeting",
      ),
      false,
    );
  }
});
test("Guardian, learner, withdrawal and permission expiry invalidate the pending view and remove meetings", () => {
  const permissions = {
    ...privatePermissions,
    calendar: true,
    assignments: true,
  };
  const link = { ...learner, permissions, expires: { calendar: now + 1000 } };
  const scope = familyOverviewScope("guardian", link);
  assert.deepEqual(
    learnerAgenda(learnerSummary(link), offices, now).map(
      (entry) => entry.title,
    ),
    ["Family meeting", "Live lesson", "Quiz 1"],
  );
  assert.notEqual(scope, familyOverviewScope("other", link));
  assert.notEqual(
    scope,
    familyOverviewScope("guardian", { ...link, id: "sibling" }),
  );
  const expired = guardianPermissions(
    {
      actorId: "guardian",
      requestedAt: link.requestedAt,
      updatedAt: link.updatedAt!,
      status: "approved",
      permissions,
      expires: link.expires,
    },
    now + 1000,
  );
  for (const changed of [
    { ...link, status: "withdrawn" },
    { ...link, permissions: expired },
  ]) {
    assert.notEqual(scope, familyOverviewScope("guardian", changed));
    assert.equal(learnerSummary(changed).meetings, false);
    assert.equal(learnerSummary(changed).dates, undefined);
  }
});

test("A lesson in progress takes priority over later classes until its exact end", () => {
  const current = { ...lesson("active", -1), end: hour(1) };
  const schedule = [
    {
      id: own.id,
      role: "teacher",
      events: [
        { ...lesson("unknown end", -1), end: null },
        lesson("following", 1),
        current,
      ],
    },
  ];
  const { next, later } = instructorTimetable([own], schedule, now);
  assert.equal(next?.event.id, current.id);
  assert.deepEqual(
    later.map((entry) => entry.event.id),
    ["following"],
  );
  const boundary = instructorTimetable(
    [own],
    schedule,
    Date.parse(current.end),
  );
  assert.equal(boundary.next?.event.id, "following");
  assert.deepEqual(boundary.later, []);
});

test("A refreshed family grant generation invalidates the previous draft and withdrawn records", () => {
  const permissions = {
    scores: true,
    activity: true,
    assignments: true,
    attendance: true,
    calendar: true,
  };
  const active = { ...learner, permissions };
  const generation = familyOverviewScope("guardian", active);
  const renewed = { ...active, updatedAt: hour(0) };
  assert.notEqual(generation, familyOverviewScope("guardian", renewed));
  const summary = learnerSummary(renewed);
  assert.equal(summary.change, -30);
  assert.equal(summary.note?.summary, "Released");
  const revoked = learnerSummary({ ...renewed, status: "withdrawn" });
  assert.deepEqual(revoked, learnerSummary(undefined));
  assert.deepEqual(learnerAgenda(revoked, offices, now), []);
});
