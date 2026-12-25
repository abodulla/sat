import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { Classroom } from "../lib/academy.ts";
import { retryAtomicUpdate } from "../lib/domain/atomic-update.ts";
import { amend, validateMakeupSchedule } from "../lib/domain/lesson-actions.ts";
import { book } from "../lib/domain/teaching.ts";
import {
  changeRooms,
  roomMatches,
  type SiteCalendar,
} from "../lib/domain/room-reservations.ts";

const date = "2025-01-01";
const time = (minutes: number) =>
  new Date(Date.now() + minutes * 60000).toISOString();
function classroom(): Classroom {
  const createdAt = time(-120);
  const members = ["a", "b", "c"].map((id) => ({
    id,
    name: id,
    joinedAt: createdAt,
  }));
  const r: Classroom = {
    id: randomUUID(),
    name: "Math",
    code: "",
    description: "",
    teacherId: "t",
    teacherName: "Tutor",
    createdAt,
    members,
    assignments: [],
    submissions: [],
    attendance: members.map((m) => ({
      studentId: m.id,
      status: "absent",
      date,
      note: "",
      updatedAt: createdAt,
    })),
  };
  for (const minutes of [60, 180]) {
    amend(r, "t", "teacher", {
      action: "session",
      start: time(minutes),
      title: "Algebra",
      minutes: 45,
      repeat: 1,
      confirm: true,
    });
  }
  return r;
}
const offer = (r: Classroom, student = "a", index = 0) =>
  amend(r, "t", "teacher", {
    action: "makeup",
    student,
    date,
    event: r.events![index].id,
    capacity: 1,
  });
const accept = (r: Classroom, student = "a", event = r.events![0].id) =>
  amend(r, student, "student", { action: "makeupAccept", date, event });

test("makeups check group availability at offer and acceptance, allowing a new choice", () => {
  const r = classroom();
  const group = {
    id: "group",
    name: "Math",
    members: ["a"],
    capacity: 4,
    slot: time(30),
  };
  book(r).groups.push(group);
  assert.throws(() => offer(r), /unavailable/);
  assert.deepEqual(book(r).makeups, []);
  group.members = [];
  offer(r);
  group.members = ["a"];
  const snapshot = structuredClone(r);
  assert.throws(() => accept(r), /unavailable/);
  assert.deepEqual(r, snapshot);
  offer(r, "a", 1);
  assert.throws(() => accept(r), /eligible/);
  accept(r, "a", r.events![1].id);
  assert.throws(() => accept(r, "a", r.events![1].id), /eligible/);
  assert.throws(() => offer(r, "a", 1), /credit/);
  assert.equal(book(r).makeups.length, 1);
  assert.deepEqual(r.attendance, snapshot.attendance);
});

test("classroom and exam conflicts are learner-specific and half-open", () => {
  const r = classroom(),
    other = classroom();
  const { id, startsAt, endsAt } = r.events![0];
  other.events = structuredClone(r.events);
  assert.throws(
    () => validateMakeupSchedule(r, "a", id, [other]),
    /unavailable/,
  );
  other.members = other.members.filter((m) => m.id !== "a");
  validateMakeupSchedule(r, "a", id, [other]);
  const start = Date.parse(startsAt),
    end = Date.parse(endsAt!);
  validateMakeupSchedule(
    r,
    "a",
    id,
    [],
    [
      { start: start - 1, end: start },
      { start: end, end: end + 1 },
    ],
  );
  assert.throws(
    () =>
      validateMakeupSchedule(
        r,
        "a",
        id,
        [],
        [{ start: start - 1, end: start + 1 }],
      ),
    /unavailable/,
  );
  r.events!.push({ ...r.events![0], id: "exam", kind: "exam" });
  assert.throws(() => offer(r), /unavailable/);
});

test("withdrawn enrollment, corrected absences and cancellation invalidate pending offers", () => {
  for (const change of [
    (r: Classroom) => {
      r.members.shift();
    },
    (r: Classroom) => {
      r.attendance![0].status = "excused";
    },
    (r: Classroom) =>
      amend(r, "t", "teacher", {
        action: "cancel",
        confirm: true,
        event: r.events![0].id,
      }),
  ]) {
    const r = classroom();
    const id = r.events![0].id;
    offer(r);
    change(r);
    const snapshot = structuredClone(r);
    assert.throws(() => accept(r, "a", id));
    assert.deepEqual(r, snapshot);
  }
});

test("only one learner can claim the final seat across competing writes", async () => {
  let current = classroom();
  offer(current);
  offer(current, "b");
  const attendance = structuredClone(current.attendance);
  const claim = (who: string) =>
    retryAtomicUpdate<Classroom, string>(
      async () => current,
      (r) => {
        accept(r!, who);
        return { next: r!, result: who };
      },
      async (previous, next) => {
        if (previous !== current) return false;
        current = next;
        return true;
      },
    );
  const results = await Promise.allSettled([claim("a"), claim("b")]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const snapshot = structuredClone(current);
  assert.throws(() => offer(current, "c"), /full/);
  assert.deepEqual(current, snapshot);
  assert.equal(book(current).makeups.filter((m) => m.accepted).length, 1);
  assert.deepEqual(current.attendance, attendance);
});

test("room confirmation rechecks the chosen site and all filters after every competing write", async () => {
  const room = {
    id: randomUUID(),
    location: "East Hall",
    accessible: true,
    capacity: 12,
    equipment: "Screen, Mic",
    name: "A",
  };
  const alternative = { ...room, id: randomUUID(), name: "B" };
  const branch = {
    id: randomUUID(),
    location: room.location,
    name: "East",
    classIds: [],
  };
  const filter = {
    location: "East",
    equipment: "MIC, screen",
    accessible: true,
    seats: 12,
    start: 200,
    end: 300,
    freeOnly: true,
  };
  const command = {
    ...filter,
    id: randomUUID(),
    action: "reserve",
    roomId: room.id,
    branchId: branch.id,
    expectedLocation: room.location,
  };
  const base: SiteCalendar = {
    branches: [branch],
    rooms: [room, alternative],
    bookings: [
      { id: randomUUID(), roomId: room.id, seats: 1, start: 100, end: 200 },
    ],
  };
  assert.equal(roomMatches(base, filter).length, 2);
  for (const patch of [
    { rooms: [{ ...room, equipment: "Screen, Mic stand" }, alternative] },
    { rooms: [{ ...room, accessible: false }, alternative] },
    { rooms: [{ ...room, capacity: 11 }, alternative] },
    { rooms: [{ ...room, location: "East Annex" }, alternative] },
    { branches: [{ ...branch, id: randomUUID() }] },
    {
      bookings: [
        ...base.bookings,
        { ...base.bookings[0], id: randomUUID(), start: 200, end: 201 },
      ],
    },
  ]) {
    let current = base;
    const competing = { ...base, ...patch };
    const snapshot = structuredClone(competing);
    await assert.rejects(
      retryAtomicUpdate<SiteCalendar, boolean>(
        async () => current,
        (state) => ({ next: changeRooms(state!, command, 0), result: true }),
        async () => {
          current = competing;
          return false;
        },
      ),
      /conflict|requirements|capacity/,
    );
    assert.deepEqual(current, snapshot);
    assert.equal(
      changeRooms(
        current,
        {
          ...command,
          roomId: alternative.id,
          branchId: competing.branches![0].id,
        },
        0,
      ).bookings.at(-1)?.roomId,
      alternative.id,
    );
  }
  for (const invalid of [
    { accessible: "yes" },
    { equipment: ["Screen"] },
    { location: null },
  ])
    assert.throws(() => changeRooms(base, { ...command, ...invalid }, 0));
});

test("assigned exams respect personal extra time before seat allocation", () => {
  const r = classroom();
  r.assignments.push({
    id: "exam",
    kind: "exam",
    title: "Test",
    description: "",
    section: "math",
    difficulty: "all",
    questionIds: [],
    customQuestions: [],
    durationMinutes: 20,
    dueAt: time(50),
    createdAt: time(-80),
    materialsDeclaration: "authorized",
    rules: { examId: "exam", starts: time(30), recipients: ["a", "b"] },
    extensions: { a: time(65), c: time(65) },
  });
  assert.throws(() => offer(r, "a"), /unavailable/);
  offer(r, "b");
  offer(r, "c");
  r.assignments[0].extensions!.b = time(70);
  const snapshot = structuredClone(r);
  assert.throws(() => accept(r, "b"), /unavailable/);
  assert.deepEqual(r, snapshot);
  accept(r, "c");
});

test("switch approval respects the minute shown to the learner", () => {
  for (const offset of [0, 1]) {
    const r = classroom();
    const slot = new Date(time(360));
    slot.setUTCSeconds(40, 500);
    const group = {
      id: "late",
      name: "Late group",
      members: [],
      capacity: 2,
      slot: slot.toISOString(),
    };
    book(r).groups.push(group);
    slot.setUTCSeconds(0, 0);
    amend(r, "a", "student", {
      action: "switch",
      group: group.id,
      time: new Date(slot.getTime() + offset * 60000).toISOString(),
    });
    const request = book(r).moves[0];
    const approve = () =>
      amend(r, "t", "teacher", {
        action: "resolve",
        request: request.id,
        confirm: true,
        reason: "Confirmed meeting time",
      });
    if (offset) {
      assert.throws(approve, /time differs/);
      assert.equal(request.status, "pending");
    } else {
      approve();
      assert.equal(request.status, "accepted");
    }
  }
});
