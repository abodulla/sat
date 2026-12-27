import test from "node:test";
import assert from "node:assert/strict";
import {
  seatForecast,
  selectBatch,
  allocateBatch,
  suggestions,
} from "../lib/domain/center-planning.ts";
import {
  initialSeats,
  activeSeats,
  changeSeats,
} from "../lib/domain/sponsored-seats.ts";
import { academicReport, period } from "../lib/domain/center-academic.ts";
import type { AcademicRoom } from "../lib/domain/teaching-evidence.ts";

const now = Date.parse("2026-07-01T12:00Z");
const ledger = changeSeats(initialSeats(), "admin", "provisioned", now, {
  expected: "initial",
  action: "provision",
  reason: "Summer study",
  count: 2,
  days: 1,
  limits: { tutor: 8, agent: 4, coach: 4 },
});
const seat = (learner: string) => ({
  learner,
  id: "seat-" + learner,
  classroom: "a",
  management: "revision",
  consent: "approved",
  joined: "2026-06-20",
});
const enrolled = (learner: string, classroom = "a") => ({
  learner,
  classroom,
  roomName: "Math " + classroom,
  name: "Learner " + learner,
});

test("L16 counts each enrollment once per learner and subtracts coverage before capacity, without mutation", () => {
  const before = structuredClone(ledger);
  const rows = [
    enrolled("one", "b"),
    enrolled("one"),
    enrolled("two"),
    enrolled("two", "b"),
    enrolled("three"),
    enrolled("four"),
  ];
  const { forecast, candidates } = seatForecast(
    2,
    rows,
    new Set(["two", "unrelated"]),
    ledger,
    now,
  );
  assert.deepEqual(forecast, {
    classes: 2,
    enrollments: 6,
    learners: 4,
    covered: 1,
    demand: 3,
    blocked: 0,
    available: 2,
    shortfall: 1,
  });
  assert.deepEqual(candidates, [
    enrolled("one"),
    enrolled("three"),
    enrolled("four"),
  ]);
  assert.deepEqual(selectBatch(["three", "one"], candidates, 2), [
    "one",
    "three",
  ]);
  for (const invalid of [
    null,
    [],
    ["one", "one"],
    ["two"],
    ["four", "three", "one"],
  ])
    assert.throws(() => selectBatch(invalid, candidates, 2));
  assert.deepEqual(ledger, before);
});

test("C15 preview failures preserve ledger, release and expiry never renew a simulated seat", () => {
  const batch = [seat("one"), seat("two")];
  const allocate = (rows: typeof batch) =>
    allocateBatch(ledger, "center", "Summer session", now, rows);
  assert.throws(() => allocate([...batch, seat("three")]));
  assert.throws(() => allocate([batch[0], batch[0]]));
  assert.throws(() => allocateBatch(ledger, "center", "", now, batch));
  assert.equal(ledger.seats.length, 0);
  const assigned = allocate(batch);
  assert.equal(assigned.history.length, 3);
  assert.equal(activeSeats(assigned, ledger.budget.until - 1).length, 2);
  assert.deepEqual(activeSeats(assigned, ledger.budget.until), []);
  assert.throws(() => allocateBatch(assigned, "center", "Retry", now, batch));
  const released = changeSeats(assigned, "center", "released", now, {
    action: "release",
    expected: assigned.revision,
    seat: batch[0].id,
    reason: "Schedule changed",
  });
  assert.deepEqual(
    activeSeats(released, now).map((s) => s.learner),
    ["two"],
  );
  const extended = changeSeats(released, "admin", "next", now, {
    action: "provision",
    expected: released.revision,
    reason: "New cohort",
    count: 2,
    days: 30,
    limits: ledger.budget.limits,
  });
  assert.deepEqual(activeSeats(extended, ledger.budget.until), []);
  const after = seatForecast(
    1,
    [enrolled("one"), enrolled("two")],
    new Set(["two"]),
    extended,
    ledger.budget.until,
  );
  assert.equal(after.forecast.available, 2);
  assert.deepEqual(after.candidates, [enrolled("one")]);
});
test("C15 an inactive seat blocks reassignment but does not count as coverage", () => {
  const allocated = allocateBatch(ledger, "center", "One seat", now, [
    seat("one"),
  ]);
  const { forecast, candidates } = seatForecast(
    1,
    [enrolled("one", "b")],
    new Set(),
    allocated,
    now,
  );
  assert.equal(forecast.covered, 0);
  assert.equal(forecast.demand, 1);
  assert.equal(forecast.blocked, 1);
  assert.deepEqual(candidates, []);
});
test("C16 derives classroom suggestions from the report, excludes private evidence and avoids conflicting slots", () => {
  const room = {
    name: "Saturday class",
    id: "room",
    teacherName: "Private instructor",
    centerManagement: { centerId: "center", status: "active" },
    members: [
      {
        id: "student",
        name: "Private name",
        joinedAt: "2026-06-02",
        centerConsent: {
          centerId: "center",
          version: 1,
          acknowledgedAt: "2026-06-02",
        },
      },
    ],
    submissions: [],
    assignments: [
      {
        id: "private",
        title: "Private task",
        createdAt: "2026-06-22",
        kind: "assignment",
        dueAt: null,
      },
    ],
  } as unknown as AcademicRoom;
  const range = period("2026-06-01", "2026-06-30", now);
  const report = academicReport(room, range, null);
  const first = suggestions(report, [], 1, now);
  assert.match(first.source.join(" "), /Saturday class.*2026-06-01.*0 of 1/);
  assert.doesNotMatch(JSON.stringify(first), /Private/);
  assert.match(first.announcement!, /assignment/);
  assert.equal(first.timetable?.startsAt, "2026-07-02T14:00:00.000Z");
  const events = Array.from({ length: 7 }, (_, i) => ({
    id: String(i),
    title: "Private event",
    description: "",
    session: false,
    kind: "lesson" as const,
    startsAt: `2026-07-0${2 + i}T14:20:00Z`,
    endsAt: null,
  }));
  assert.equal(
    suggestions(report, events.slice(0, 1), 0, now).timetable?.startsAt,
    "2026-07-03T14:00:00.000Z",
  );
  assert.equal(suggestions(report, events, 0, now).timetable, null);
  assert.equal(suggestions(report, [], 0, now).announcement, null);
  room.members = [];
  assert.equal(
    suggestions(academicReport(room, range, null), [], 0, now).timetable,
    null,
  );
});
