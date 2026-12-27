import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const links = "/api/consent-links";
const rooms = "/api/center/rooms";
const duties = "/api/center/staff";

// Reuse the seeded households and classrooms from Phase 7. The same two
// learners must end this race enrolled exactly once for the seat forecast.
export async function finalSeat(
  { call, ids, center, staff, learners, mode },
  id,
  code,
) {
  const desk = "/api/center/classrooms/" + id;
  const current = async () => (await call(center, desk)).classroom;
  const save = (classroom, data, status) =>
    call(
      center,
      desk,
      { ...data, expectedRevision: classroom.revision },
      status,
    );
  const empty = await current();
  const branchId = randomUUID();
  await call(center, rooms, {
    action: "addBranch",
    id: branchId,
    name: "West campus",
    location: "West",
  });
  const place = (branchId) =>
    call(center, rooms, { action: "place", id, branchId });
  await place(branchId);
  await place(null);
  await save(empty, { action: "capacity", capacity: 1 }, 409);
  await place(branchId);
  await save(await current(), { action: "capacity", capacity: 1 });
  const join = (user) =>
    call(user, "/api/classrooms", {
      action: "join",
      code,
      centerConsent: { centerId: ids[center], version: 1 },
    });
  const pending = await current();
  assert.equal(pending.pendingMembers.length, 2);
  const approve = (studentId) => ({
    action: "enrollment",
    decision: "approve",
    studentId,
  });
  const race = await Promise.all(
    pending.pendingMembers.map(({ id }) =>
      save(pending, approve(id), [200, 409]),
    ),
  );
  assert.equal(race.filter((x) => x.classroom).length, 1);
  const full = await current();
  assert.equal(full.members.length, 1);
  assert.equal(full.pendingMembers.length, 1);
  const waiting = full.pendingMembers[0].id;
  assert.notEqual(full.members[0].id, waiting);
  await save(full, approve(waiting), 400);
  await save(full, { action: "capacity", capacity: 2 });
  await save(await current(), approve(waiting));
  const replays = await Promise.all(learners.slice(0, 2).map(join));
  assert.ok(replays.every((r) => r.status === "approved"));
  const enrolled = await current();
  assert.deepEqual(
    enrolled.members.map((m) => m.id).sort(),
    learners
      .slice(0, 2)
      .map((u) => ids[u])
      .sort(),
  );
  assert.deepEqual(enrolled.pendingMembers, []);

  await call(center, links, {
    kind: "center",
    action: "request",
    email: staff + "@example.test",
  });
  await call(staff, links, {
    kind: "center",
    action: "approve",
    requesterId: ids[center],
  });
  const grant = {
    action: "staff",
    staffId: ids[staff],
    scopes: ["attendance"],
    branchId,
  };
  await save(enrolled, { ...grant, branchId: null }, 409);
  await save(enrolled, grant);
  const [offer] = (await call(staff, duties)).duties;
  assert.equal(offer.classroom, undefined);
  const { grantId } = offer;
  const accepted = await call(staff, duties, {
    action: "accept-duty",
    roomId: id,
    grantId,
  });
  assert.equal(accepted.duties.length, 1);
  const view = accepted.duties[0].classroom;
  assert.equal(view.id, id);
  assert.equal(view.code, "");
  assert.equal(view.members.length, 2);
  const draft = {
    action: "attendance",
    roomId: id,
    grantId,
    expectedRevision: view.revision,
    studentId: waiting,
    date: new Date().toISOString().slice(0, 10),
    status: "absent",
  };
  await save(await current(), { ...grant, scopes: [] });
  await call(staff, duties, draft, 403);
  assert.deepEqual((await call(staff, duties)).duties, []);
  assert.deepEqual((await current()).attendance, []);

  const roomId = randomUUID();
  await call(center, rooms, {
    action: "add",
    id: roomId,
    location: "West",
    name: "West room",
    capacity: 4,
    accessible: true,
    equipment: "",
  });
  const start = Date.now() + 86400000;
  const booking = {
    action: "reserve",
    roomId,
    start,
    end: start + 3600000,
    seats: 2,
    branchId,
  };
  const reserve = () =>
    call(center, rooms, { ...booking, id: randomUUID() }, [200, 409]);
  const results = await Promise.all([reserve(), reserve()]);
  assert.equal(results.filter((x) => x.bookings).length, 1);
  assert.equal((await call(center, rooms)).bookings.length, 1);
  console.log(
    "PASS",
    mode,
    "Q07 branch revision, final seat, waiting list, replay, withdrawn duty and room conflict",
  );
}

export async function familyWithdrawal(
  {
    call,
    ids,
    parent,
    peer,
    teacher,
    learners: [child, sibling],
    rooms: [id],
    mode,
    read,
    write,
  },
  browser,
) {
  const studentId = ids[child];
  const snapshot = async (who, student = child) =>
    (await call(who, links + "?kind=parent")).links.find(
      (l) => l.id === ids[student],
    );
  const change = (scope, enabled) =>
    call(child, links, {
      kind: "parent",
      action: "sharing",
      scope,
      enabled,
      requesterId: ids[parent],
    });
  for (const scope of ["scores", "assignments", "calendar", "attendance"])
    await change(scope, true);
  for (const [who, learner] of [
    [peer, child],
    [parent, sibling],
  ]) {
    await call(who, links, {
      kind: "parent",
      action: "request",
      email: learner + "@example.test",
    });
    await call(learner, links, {
      kind: "parent",
      action: "approve",
      requesterId: ids[who],
      permissions: {
        scores: who === peer,
        attendance: who === parent,
        activity: false,
        assignments: false,
        calendar: false,
      },
    });
  }
  const day = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  await call(teacher, "/api/classrooms/" + id + "/attendance", {
    date: day,
    studentId,
    status: "present",
    note: "Private register note",
  });
  const other = await snapshot(peer);
  const siblingAccess = await snapshot(parent, sibling);
  assert.equal(other.progress.latestScore.score, 1250);
  assert.equal(other.attendance, undefined);
  assert.deepEqual(siblingAccess.progress, {});
  const grant = await snapshot(parent);
  const board = (link) =>
    "/api/family-board?" +
    new URLSearchParams({
      learner: studentId,
      guardian: ids[parent],
      consent: link.updatedAt,
    });
  const contact = "/api/family-contact?room=" + id + "&learner=" + studentId;
  const thread = async () => (await call(parent, contact)).conversations[0];
  const message = {
    confirmed: true,
    id: randomUUID(),
    ref: (await thread()).ref,
    text: "Can we arrange a review?",
  };
  await call(parent, contact, message);
  const pending = {
    ...message,
    id: randomUUID(),
    text: "Check the result of 1250",
  };
  assert.match(
    (await call(parent, board(grant) + "&summary=1")).summary,
    /1250/,
  );
  // Hold the weekly digest in quiet hours until sharing changes. Move only
  // this isolated recipient's delivery clock, never the system clock.
  const hour = new Date().getUTCHours();
  const prefs = {
    action: "preferences",
    weekly: true,
    day: 0,
    hour: 0,
    quietFrom: hour,
    quietTo: (hour + 2) % 24,
    urgent: false,
    zone: "UTC",
    revision: "new",
  };
  assert.deepEqual((await call(parent, board(grant), prefs)).messages, []);
  const key = [
    "family-board:v1",
    studentId,
    ids[parent],
    grant.requestedAt,
  ].join(":");
  const queued = read(key);
  assert.deepEqual(queued.outbox, []);
  const withdraw = () => change("scores", false);
  if (browser)
    await browser("withdrawScores", { withdraw, text: pending.text });
  else await withdraw();
  queued.prefs.quietFrom = queued.prefs.quietTo;
  write(key, queued);
  await call(parent, board(grant), undefined, 403);
  await call(parent, contact, pending, 403);
  await call(teacher, "/api/family-contact?room=" + id, pending, 403);
  const now = await snapshot(parent);
  assert.equal(now.progress.latestScore, undefined);
  assert.equal(now.progress.scoreHistory, undefined);
  assert.deepEqual(
    now.attendance.map((m) => [m.date, m.status]),
    [[day, "present"]],
  );
  assert.doesNotMatch(JSON.stringify(now.attendance), /Private register note/);
  const digest = (await call(parent, board(now))).messages.join(" ");
  assert.match(digest, /Attendance marks/);
  assert.equal(read(key).outbox.length, 1);
  assert.deepEqual((await call(parent, board(now))).messages, [digest]);
  assert.equal(read(key).outbox.length, 1);
  assert.doesNotMatch(JSON.stringify(read(key).outbox), /1250|recorded score/i);
  assert.doesNotMatch(digest, /1250|score/i);
  const { csv } = await call(parent, "/api/account/report", { studentId });
  assert.doesNotMatch(csv, /1250|score|accuracy/i);
  assert.deepEqual(
    (await thread()).messages.map((m) => m.text),
    [message.text],
  );
  assert.deepEqual(await snapshot(peer), other);
  assert.deepEqual(await snapshot(parent, sibling), siblingAccess);
  console.log(
    "PASS",
    mode,
    "Q06 independent guardians and siblings, stale contact previews, digest, export and attendance",
  );
}
