import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function testVenues({ request, roomId, center, event }) {
  const owner = { user: "managed-center", expectedAccountId: center.user.id };
  const book = (body, status = 200) =>
    request("/api/center/rooms", { ...owner, method: "POST", body, status });
  const branchId = randomUUID(),
    venue = randomUUID(),
    other = randomUUID();
  const latest = async () =>
    (await request("/api/center/classrooms/" + roomId, owner)).classroom;
  const current = (await latest()).events[0];
  const add = {
    action: "add",
    equipment: "",
    name: "A",
    capacity: 10,
    accessible: true,
  };
  await book({ ...add, id: venue, location: "East" });
  await book({ ...add, id: other, location: "West" });
  await book({
    action: "addBranch",
    id: branchId,
    name: "East campus",
    location: "east",
  });
  await book({ action: "place", id: randomUUID(), branchId }, 403);
  await book({ action: "place", id: roomId, branchId });
  const link = {
    action: "link",
    classId: roomId,
    eventId: current.id,
    startsAt: current.startsAt,
    endsAt: current.endsAt,
    roomId: venue,
  };
  await book({ ...link, roomId: other }, 409);
  await book({ ...link, endsAt: current.startsAt }, 409);
  await book({ ...link, classroomBranchId: null }, 409);
  await book({ ...link, equipment: "projector" }, 409);
  await book({action:"remove",id:venue});
  await book({...add,id:venue,location:"East",accessible:false});
  await book({...link,accessible:true},409);
  await book({action:"remove",id:venue});
  await book({...add,id:venue,location:"East"});
  assert.equal((await latest()).events[0].venue, undefined);
  const results = await Promise.all([
    book(link, [200, 409]),
    book(link, [200, 409]),
  ]);
  assert.equal(results.filter((r) => r.bookings).length, 1);
  const saved = results.find((r) => r.bookings);
  const booking = saved.bookings.find((b) => b.link?.classId === roomId);
  assert.equal(booking.seats, 1);
  assert.equal((await latest()).events[0].venue, "A · East");
  const student = async () =>
    (await request("/api/classrooms/" + roomId, { user: "managed-student" }))
      .room;
  assert.equal((await student()).events[0].venue.name, "A");
  await book({ action: "place", id: roomId, branchId: null }, 409);
  await book({ action: "removeBranch", id: branchId }, 409);
  await book(
    {
      action: "reserve",
      id: randomUUID(),
      roomId: venue,
      start: booking.start,
      end: booking.end,
      seats: 1,
    },
    409,
  );
  await request("/api/center/classrooms/" + roomId, {
    ...owner,
    method: "POST",
    body: {
      ...event,
      eventAction: "delete",
      eventId: current.id,
      expectedRevision: (await latest()).revision,
    },
    status: 409,
  });
  await book({ action: "cancel", id: booking.id });
  assert.equal((await student()).events[0].venue, undefined);
  await book({ action: "place", id: roomId, branchId: null });
  await book({ action: "removeBranch", id: branchId });
  for (const id of [venue, other]) await book({ action: "remove", id });
  console.log(
    "PASS: branch assignments, competing linked bookings, session visibility, overlap, revision guards and cancellation.",
  );
}
