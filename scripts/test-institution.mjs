import assert from "node:assert/strict";
export async function testInstitution({
  request,
  teacher,
  center,
  roomId,
  learner,
}) {
  const owner = { user: "managed-center", expectedAccountId: center.user.id };
  const admin = {
    user: "admin",
    expectedAccountId: (await request("/api/auth/me", { user: "admin" })).user
      .id,
  };
  const staff = (await request("/api/auth/me", { user: "teacher2" })).user;
  const delegate = { user: "teacher2", expectedAccountId: staff.id };
  const roomUrl = "/api/center/classrooms/" + roomId;
  const latest = async () => (await request(roomUrl, owner)).classroom;
  const grant = async (scopes, status = 200, expiresAt) =>
    request(roomUrl, {
      ...owner,
      method: "POST",
      status,
      body: {
        action: "staff",
        scopes,
        staffId: staff.id,
        expiresAt,
        expectedRevision: (await latest()).revision,
      },
    });
  const duties = (data, status = 200) =>
    request("/api/center/staff", {
      ...delegate,
      method: data ? "POST" : "GET",
      body: data,
      status,
    });
  const consent = (user, body) =>
    request("/api/consent-links", {
      method: "POST",
      user,
      body: { kind: "center", ...body },
    });
  await grant(["schedule"], 403);
  await consent(owner.user, { action: "request", email: staff.email });
  await consent(delegate.user, {
    action: "approve",
    requesterId: center.user.id,
  });
  await grant(["schedule"], 400, Date.now() - 1);
  await grant(["schedule"], 200, Date.now() + 3600000);
  const duty = (await duties()).duties.find((r) => r.id === roomId);
  assert.equal(duty.classroom, undefined);
  const binding = { roomId, grantId: duty.grantId };
  await duties(
    {
      ...binding,
      action: "event",
      expectedRevision: (await latest()).revision,
    },
    403,
  );
  const view = (
    await duties({ ...binding, action: "accept-duty" })
  ).duties.find((d) => d.id === roomId).classroom;
  assert.equal(view.code, "");
  assert.deepEqual(
    [view.members, view.pendingMembers, view.attendance],
    [[], [], []],
  );
  assert.ok(view.events.length);
  assert.ok(!JSON.stringify(view).includes(learner.user.id));
  await duties(
    { ...binding, action: "attendance", expectedRevision: view.revision },
    403,
  );
  const event = {
    ...binding,
    action: "event",
    kind: "lesson",
    eventAction: "create",
    title: "Staff session",
    description: "Local",
    startsAt: new Date(Date.now() + 9000000).toISOString(),
    expectedRevision: view.revision,
  };
  const next = (await duties(event)).duties.find(
    (d) => d.id === roomId,
  ).classroom;
  const added = next.events.find((item) => item.title === event.title);
  assert.ok(added);
  await duties({
    ...event,
    eventAction: "delete",
    eventId: added.id,
    expectedRevision: next.revision,
  });
  await grant([]);
  await duties(event, 403);
  assert.equal((await duties()).duties.length, 0);
  await grant(["attendance"]);
  await consent(delegate.user, {
    action: "revoke",
    requesterId: center.user.id,
  });
  assert.equal((await duties()).duties.length, 0);
  await grant([]);
  const endpoint = "/api/center/seats",
    adminUrl = endpoint + "?center=" + center.user.id;
  const customer = (body, status = 200) =>
    request(endpoint, { ...owner, method: "POST", status, body });
  const provision = {
    action: "provision",
    expected: "initial",
    days: 7,
    count: 1,
    limits: { tutor: 60, agent: 60, coach: 60 },
  };
  await customer(provision, 403);
  await request(adminUrl, { ...delegate, status: 403 });
  const cap = await request(adminUrl, {
    ...admin,
    body: provision,
    method: "POST",
  });
  const allocate = {
    expected: cap.revision,
    action: "grant",
    classroom: roomId,
    learner: learner.user.id,
  };
  await customer({ ...allocate, learner: teacher.user.id }, 403);
  const seats = await Promise.all([
    customer(allocate, [200, 409]),
    customer(allocate, [200, 409]),
  ]);
  assert.equal(seats.filter((r) => r.used === 1).length, 1);
  const paid = seats.find((r) => r.used === 1);
  assert.ok(
    !JSON.stringify(await request(adminUrl, admin)).includes(learner.user.id),
  );
  const access = () =>
    request("/api/account/study-access", {
      user: "managed-student",
      expectedAccountId: learner.user.id,
    });
  assert.ok((await access()).planNames.some((s) => s.startsWith("Sponsored")));
  assert.ok((await access()).features.tutor >= 60);
  await customer({
    action: "release",
    expected: paid.revision,
    seat: paid.seats[0].id,
  });
  assert.ok(!(await access()).planNames.some((s) => s.startsWith("Sponsored")));
  console.log(
    "PASS: per-class duties, withheld roster, staff revocation, seat budget races and study sponsorship withdrawal.",
  );
}
