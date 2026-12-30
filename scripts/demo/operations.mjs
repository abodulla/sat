import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Called once for a newly provisioned local account set. All writes go through
// the approved classroom, room reservations, review and support APIs.
export async function seedOperations({ api, users, room, learners, day, at }) {
  const center = (path, body) => api("center", path, body);
  const book = (body) => center("/api/center/rooms", body);
  const branchId = randomUUID();
  const venue = randomUUID();
  const location = "Maadi";
  await book({
    action: "addBranch",
    id: branchId,
    name: "Maadi campus",
    location,
  });
  await book({ action: "place", id: room.id, branchId });
  await book({
    action: "add",
    id: venue,
    name: "Studio 2",
    location,
    capacity: 12,
    equipment: "Projector and whiteboard",
    accessible: true,
  });
  await book({
    action: "add",
    id: randomUUID(),
    name: "Seminar room",
    location,
    capacity: 8,
    equipment: "Whiteboard",
    accessible: true,
  });

  const path = "/api/center/classrooms/" + room.id;
  let current = (await center(path)).classroom;
  assert.equal(
    current.members.length,
    learners.length,
    "Complete enrollment before scheduling.",
  );
  const update = async (body) => {
    current = (
      await center(path, { ...body, expectedRevision: current.revision })
    ).classroom;
  };
  await update({ action: "capacity", capacity: 8 });
  // Show a same-day class only while there is still time to attend it.
  const offset = at(0, 18) > Date.now() + 1800000 ? 0 : 1;
  const lessons = [
    [
      offset,
      "Reading for evidence",
      "Compare two claims and choose the strongest supporting detail.",
    ],
    [
      offset + 2,
      "Graphing linear models",
      "Use the graphing calculator to check slopes and intercepts.",
    ],
    [
      offset + 5,
      "SAT practice review",
      "Bring one question to work through with the group.",
    ],
  ];
  for (const [when, title, description] of lessons) {
    const startsAt = new Date(at(when, 18)).toISOString();
    const endsAt = new Date(at(when, 19)).toISOString();
    await update({
      action: "event",
      eventAction: "create",
      kind: "lesson",
      title,
      description,
      startsAt,
      endsAt,
    });
  }
  // A linked booking also updates the classroom revision, so refresh it after linking.
  for (const [, title] of lessons) {
    const event = current.events.find((item) => item.title === title);
    await book({
      action: "link",
      branchId,
      classroomBranchId: branchId,
      roomId: venue,
      classId: room.id,
      eventId: event.id,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
    });
  }
  current = (await center(path)).classroom;
  const marks = [
    [-6, "present", "present", "excused"],
    [-4, "late", "present", "absent"],
    [-2, "present", "late", "present"],
  ];
  for (const [when, ...statuses] of marks) {
    for (const [index, role] of learners.entries()) {
      await update({
        action: "attendance",
        studentId: users[role].id,
        date: day(when),
        status: statuses[index],
      });
    }
  }
  // Correct one saved mark with a reason. Leave today's register open.
  await update({
    action: "attendance",
    studentId: users.learner2.id,
    date: day(-2),
    expected: "late",
    status: "present",
    reason: "Confirmed on-time arrival in the signed register.",
  });
  assert.equal(current.attendance.length, learners.length * marks.length);
  assert.equal(
    current.attendance.find(
      (m) => m.studentId === users.learner2.id && m.date === day(-2),
    )?.status,
    "present",
  );
  assert.ok(!("submissions" in current) && !("messages" in current));
  const schedule = await book();
  assert.equal(
    schedule.bookings.filter((b) => b.link?.classId === room.id).length,
    lessons.length,
  );

  const board = "/api/center/updates?room=" + room.id;
  await center(board, {
    kind: "bulletin",
    revision: (await center(board)).revision,
    approved: true,
    audience: "class",
    body: "Meet in Studio 2 at the Maadi campus. Bring one reading question to discuss.",
  });
  // Staff evidence is independent of classroom permissions. Leave it for review.
  await center("/api/center/review?staff=1&target=" + users.center.id, {
    action: "submit",
    expected: "initial",
    staffId: users.instructor.id,
    confirmed: true,
    text: "Demo staff roster for the Maadi campus SAT workshop.",
  });
  await api("parent", "/api/cases", {
    action: "open",
    id: randomUUID(),
    kind: "support",
    summary:
      "Where can I download the shared progress report before our next family meeting?",
  });
}
