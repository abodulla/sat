import assert from "node:assert/strict";

export async function verifyPreparation({
  request,
  registerAccount,
  student,
  adminId,
}) {
  const peer = await registerAccount("peer", {
    email: "peer@example.test",
    name: "Test Peer",
    role: "student",
    password: "isolated-test-peer",
  });
  const admin = { user: "admin", expectedAccountId: adminId };
  const actor = { user: "student", expectedAccountId: student.user.id };
  const other = { user: "peer", expectedAccountId: peer.user.id };
  const issue = {
    method: "POST",
    body: { email: "pending-peer@example.test", role: "student" },
  };
  await request("/api/admin/invitations", { ...issue, ...actor, status: 403 });
  await request("/api/admin/invitations", {
    ...issue,
    ...admin,
    expectedAccountId: peer.user.id,
    status: 409,
  });
  const invite = await request("/api/admin/invitations", {
    ...issue,
    ...admin,
  });
  assert.match(invite.path, /^\/\?entry=register#invite=[a-f0-9]{64}$/);
  assert.ok(invite.expiresAt > Date.now());

  const questions = (
    await request("/api/questions?section=math&count=5", other)
  ).questions;
  const ids = questions.map((q) => q.id);
  const draft = {
    id: crypto.randomUUID(),
    section: "math",
    category: "all",
    difficulty: "all",
    freshOnly: false,
    questionIds: ids,
    index: 2,
    start: Date.now(),
    timerMinutes: 15,
    answers: { [ids[0]]: 1 },
    guesses: [ids[0]],
  };
  const initial = await request("/api/workspace", other);
  const save = {
    ...other,
    method: "PUT",
    body: {
      expectedRevision: initial.revision,
      data: { ...initial.data, activePractice: draft },
    },
  };
  await request("/api/workspace", save);
  const device = await request("/api/auth/login", {
    user: "peer-device",
    ip: "198.51.100.87",
    method: "POST",
    body: { email: "peer@example.test", password: "isolated-test-peer" },
  });
  assert.deepEqual(device.data.activePractice, draft);
  const path = "/api/questions?view=resume&id=" + draft.id;
  assert.deepEqual(
    (await request(path, { user: "peer-device" })).questions,
    questions,
  );
  await request(path, { ...actor, status: 409 });
  await request("/api/workspace", {
    ...save,
    status: 400,
    body: {
      ...save.body,
      data: { ...initial.data, activePractice: { ...draft, index: 999 } },
    },
  });
  const restored = await request("/api/workspace", {
    ...other,
    method: "PUT",
    body: { expectedRevision: device.revision, data: initial.data },
  });
  await request("/api/workspace", {
    ...save,
    status: 409,
    body: { ...save.body, expectedRevision: device.revision },
  });
  const rollback = await request("/api/workspace", {
    ...other,
    method: "PUT",
    body: { expectedRevision: restored.revision, data: device.data },
  });
  assert.deepEqual(
    (await request("/api/workspace", other)).data.activePractice,
    draft,
  );
  assert.equal(rollback.revision, device.revision);

  const chat = (who, body, status = 200) =>
    request("/api/student-chat", {
      ...who,
      status,
      ...(body ? { method: "POST", body } : {}),
    });
  for (const user of ["parent", "teacher", "center"])
    await chat({ user }, undefined, 403);
  await chat({ ...actor, expectedAccountId: adminId }, undefined, 409);
  await chat(actor, { action: "send", text: "Before opening" }, 409);
  await chat(actor, { action: "resume" }, 403);
  await chat(admin, { action: "resume" });
  await chat(admin, { action: "send", text: "Staff posting" }, 403);
  await chat(actor, { action: "send", text: "email@example.test" }, 400);
  await chat(actor, { action: "send", text: "Can we review slope?" });
  assert.deepEqual((await chat(other)).posts, []);
  const first = (await chat(admin)).posts[0].id;
  await chat(other, { action: "approve", postId: first }, 403);
  await chat(admin, { action: "approve", postId: first });
  const shown = (await chat(other)).posts;
  assert.equal(shown.length, 1);
  assert.ok(!JSON.stringify(shown).includes(student.user.id));
  await chat(other, { action: "report", postId: first, reason: "spam" });
  assert.deepEqual((await chat(actor)).posts, []);
  assert.deepEqual((await chat(admin)).posts[0].reasons, ["spam"]);
  await chat(admin, { action: "remove", postId: first });
  await chat(actor, { action: "send", text: "Next question" });
  const second = (await chat(admin)).posts[0].id;
  await chat(admin, { action: "approve", postId: second });
  await chat(other, { action: "block", postId: second });
  assert.deepEqual((await chat(other)).posts, []);
  await chat(admin, { action: "pause" });
  assert.deepEqual((await chat(actor)).posts, []);
  await chat(other, { action: "send", text: "After pause" }, 409);
  console.log(
    "PASS: private invitation issuance, practice on two sessions, rollback, student-only chat, moderation, reporting, blocking and pause.",
  );
}
