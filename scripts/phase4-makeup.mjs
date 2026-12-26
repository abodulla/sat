import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Real enrollment in a second class. Never rely only on this lesson's roster.
export async function makeupRace({
  call,
  mode,
  ids,
  iso,
  desk,
  room,
  doIt,
  second,
  get,
  now,
  url,
  booking,
  exam,
}) {
  const extra = await call(
    "peer",
    "/api/classrooms",
    {
      action: "create",
      name: mode + " competing commitments",
      operation: randomUUID(),
    },
    201,
  );
  await call("student", "/api/classrooms", {
    action: "join",
    code: extra.code,
  });
  await call("peer", "/api/classrooms/" + extra.id + "/members", {
    action: "approve",
    studentId: ids.student,
  });
  const change = async (action, details) => {
    const revision = (await call("peer", desk)).rooms.find(
      (r) => r.id === extra.id,
    ).revision;
    return (
      await call("peer", desk, {
        action,
        revision,
        room: extra.id,
        confirm: true,
        ...details,
      })
    ).rooms.find((r) => r.id === extra.id);
  };
  const endpoints = [extra.id, second].map(id => "/api/classrooms/" + id + "/events");
  const concurrent = {
    action: "create", title: mode + " instructor overlap", kind: "lesson",
    startsAt: iso(700 + now * 48), endsAt: iso(701 + now * 48),
  };
  const race = await Promise.all(endpoints.map(path =>
    call("peer", path, concurrent, [200,409])));
  const winner = race.findIndex(r => r.event);
  assert.equal(race.filter(r => r.event).length, 1, "One instructor can teach only one concurrent lesson");
  await call("peer", endpoints[1-winner], concurrent, 409);
  await call("peer", endpoints[winner], {action:"delete", id:race[winner].event.id});
  const date = iso(-24 * (12 + now)).slice(0, 10);
  for (const studentId of [ids.student, ids.other])
    await call("teacher", url + "/attendance", {
      studentId,
      date,
      status: "absent",
    });
  const lesson = {
    start: iso(320 + now * 48),
    minutes: 40,
    title: mode + " replacement",
    repeat: 1,
    confirm: true,
  };
  const event = (await doIt("teacher", "session", lesson)).events.find(
    (e) => e.start === lesson.start,
  ).id;
  const conflict = (
    await change("session", { ...lesson, title: mode + " other class" })
  ).events[0].id;
  const transferDuring = async (slotTime, name) => {
    const created = await doIt("teacher","group",{name:mode + name, slotTime, capacity:4, members:[]});
    const group = created.groups.find(g=>g.name===mode + name).id;
    await doIt("teacher","move",{group,student:ids.student,confirm:true,reason:"Conflict check"},409);
    assert.ok(!(await get("teacher")).groups.find(g=>g.id===group).members.includes(ids.student));
  };
  const offer = { event, date, capacity: 1, student: ids.student };
  const state = async () => {
    const r = await get("teacher");
    return {
      attendance: r.attendanceRows,
      credits: r.replacements,
      bookings: (await booking()).bookings,
    };
  };
  let before = await state();
  await doIt("center", "makeup", offer, 409);
  assert.deepEqual(await state(), before);
  await change("reschedule", {
    event: conflict,
    start: iso(335 + now * 48),
    minutes: 40,
  });
  await doIt("center", "makeup", offer);
  await change("reschedule", {
    event: conflict,
    start: lesson.start,
    minutes: 40,
  });
  before = await state();
  await doIt("student", "makeupAccept", { event, date }, 409);
  assert.deepEqual(await state(), before);
  await change("cancel", { event: conflict });
  await doIt("teacher", "cancel", { event, confirm: true });
  await doIt("student", "makeupAccept", { event, date }, 409);
  // The accommodated seat runs past the ordinary exam end.
  const during = new Date(new Date(exam.end).getTime() + 120000).toISOString();
  const clash = (
    await doIt("teacher", "session", { ...lesson, start: during })
  ).events.find((e) => e.start === during).id;
  await doIt("center", "makeup", { ...offer, event: clash }, 409);
  await doIt("teacher", "cancel", { event: clash, confirm: true });
  await transferDuring(during, " exam overlap");
  await change("session", {...lesson, start:iso(410 + now * 48)});
  const otherEvent = (await call("peer", desk)).rooms.find(r=>r.id===extra.id).events.at(-1);
  await transferDuring(otherEvent.start, " timetable overlap");
  await change("cancel",{event:otherEvent.id});
  const alternative = (await doIt("teacher", "session", lesson)).events.find(
    (e) => e.start === lesson.start,
  ).id;
  for (const student of [ids.student, ids.other])
    await doIt("center", "makeup", { ...offer, event: alternative, student });
  const revision = (await get("teacher")).revision;
  const outcomes = await Promise.all(
    ["student", "other"].map((user) =>
      call(
        user,
        desk,
        {
          action: "makeupAccept",
          room,
          revision,
          event: alternative,
          date,
        },
        [200, 409],
      ),
    ),
  );
  assert.equal(outcomes.filter((o) => o.rooms).length, 1);
  before = await state();
  assert.equal(
    before.credits.filter((m) => m.event === alternative && m.accepted).length,
    1,
  );
  for (const user of ["student", "other"])
    await doIt(user, "makeupAccept", { event: alternative, date }, 409);
  assert.deepEqual(await state(), before);
  console.log(
    "PASS",
    mode,
    "makeup collision, new conflict, cancelled lesson, exam accommodation, final seat and replay",
  );
  // A second instructor changes the timetable while the center or learner
  // still has an otherwise current copy of the original classroom open.
  return async (start) => {
    const otherClass = await change("session", {
      ...lesson,
      start,
      title: mode + " concurrent lesson",
    });
    const event = otherClass.events.find((e) => e.start === start).id;
    return () => change("cancel", { event });
  };
}
