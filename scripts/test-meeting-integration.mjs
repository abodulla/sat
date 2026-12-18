import assert from "node:assert/strict";

export async function testMeetings({
  request,
  registerAccount,
  roomId,
  teacher,
  learner,
}) {
  const guardian = await registerAccount("meeting-guardian", {
    name: "Meeting Guardian",
    email: "meeting-guardian@example.test",
    password: "isolated-guardian-pass",
    role: "parent",
  });
  const owner = { user: "managed-teacher", expectedAccountId: teacher.user.id };
  const parent = {
    user: "meeting-guardian",
    expectedAccountId: guardian.user.id,
  };
  const url = "/api/family-meetings";
  const familyUrl = url + "?learner=" + learner.user.id;
  const act = (body, status = 200) =>
    request(url, {
      ...owner,
      method: "POST",
      body: { roomId, ...body },
      status,
    });
  const reserve = (body, status = 200) =>
    request(familyUrl, {
      ...parent,
      method: "POST",
      body: { roomId, ...body },
      status,
    });
  const sharing = (action, extra = {}) =>
    request("/api/consent-links", {
      method: "POST",
      user: "managed-student",
      body: { kind: "parent", action, requesterId: guardian.user.id, ...extra },
    });
  await request(familyUrl, { ...parent, status: 403 });
  await request("/api/consent-links", {
    user: parent.user,
    method: "POST",
    body: { kind: "parent", action: "request", email: learner.user.email },
  });
  await sharing("approve", {
    permissions: {
      scores: false,
      activity: false,
      calendar: true,
      assignments: false,
      attendance: false,
    },
  });
  await request(familyUrl, { ...parent, status: 403 });
  await sharing("sharing", { scope: "assignments", enabled: true });
  const offer = { action: "offer", location:"Office 4", start: Date.now() + 36000000, minutes: 30 };
  await act({...offer,location:"https://example.test"},400);
  await act(offer);
  await act({ ...offer, start: offer.start + 60000 }, 409);
  const slot = (await request(familyUrl, parent)).offices.find(
    (item) => item.id === roomId,
  ).slots[0];
  assert.ok(!slot.booked);
  assert.equal(slot.location,"Office 4");
  const booking = { action: "book", id: slot.id, revision: slot.revision };
  const races = await Promise.all([
    reserve(booking, [200, 409]),
    reserve(booking, [200, 409]),
  ]);
  assert.equal(races.filter((r) => r.offices).length, 1);
  const current = async () =>
    (await request(url, owner)).offices.find((item) => item.id === roomId)
      .slots[0];
  assert.match((await current()).participant, /Meeting Guardian/);
  assert.ok(
    !JSON.stringify(await request(familyUrl, parent)).includes(
      guardian.user.id,
    ),
  );
  await reserve({
    ...booking,
    action: "cancel",
    revision: (await current()).revision,
  });
  assert.equal((await current()).booked, false);
  await reserve({ ...booking, revision: (await current()).revision });
  await sharing("sharing", { scope: "calendar", enabled: false });
  await request(familyUrl, { ...parent, status: 403 });
  assert.equal((await current()).participant, undefined);
  await sharing("sharing", { scope: "calendar", enabled: true });
  assert.equal((await current()).booked, false);
  await act({
    ...booking,
    action: "withdraw",
    revision: (await current()).revision,
  });
  await sharing("revoke");
  console.log(
    "PASS: private family meeting availability, simultaneous booking, cancellation, independent consent and revocation.",
  );
}
