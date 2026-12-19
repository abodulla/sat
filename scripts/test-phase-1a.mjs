import assert from "node:assert/strict";

export async function testPhase1A({
  request,
  registerAccount,
  adminId,adminPassword,
  values,
  storagePrefix,
}) {
  const post = (user, path, body, status = 200, expectedAccountId) =>
    request(path, { user, method: "POST", body, status, expectedAccountId });
  const applicant = "revision-applicant",
    learner = "individual-learner";
  const signup = (name) =>
    registerAccount(name, {
      name,
      email: name + "@example.test",
      password: "fictional-pass-1a",
      role: "student",
      preferredExam: "sat",
    });
  const { user: teacher } = await signup(applicant);
  const { user: student } = await signup(learner);
  const access = "/api/access-requests",
    queue = "/api/admin/access-requests",
    users = "/api/admin/users";
  const identity = (r) => ({
    expectedRole: r.role,
    expectedRequestedAt: r.requestedAt,
    expectedRequestId: r.requestId,
  });
  const initial = (await post(applicant, access, { role: "instructor" }))
    .request;
  await post("admin", queue, {
    action: "correct",
    id: teacher.id,
    ...identity(initial),
    note: "Clarify your teaching experience.",
  });
  await post(
    applicant,
    "/api/classrooms",
    { action: "create", name: "Early access" },
    403,
  );
  const promotion = {
    email: teacher.email,
    role: "instructor",
    targetAccountId: teacher.id,
  };
  await post("admin", users, promotion, 409);
  const revised = (
    await post(
      applicant,
      access,
      {
        role: "instructor",
        revision: initial.requestId,
        response: "My teaching statement was complete.",
        dispute: true,
      },
      200,
      teacher.id,
    )
  ).request;
  assert.notEqual(revised.requestId, initial.requestId);
  const approval = { ...promotion, staffReview: identity(revised) };
  await post("admin", users, approval, 403);
  await post(
    "invite-probe",
    users,
    { ...promotion, staffReview: identity(initial) },
    409,
  );
  await post(
    "invite-probe",
    users,
    { ...approval, staffExpiresAt: Date.now() - 1 },
    400,
  );
  await post("invite-probe", users, {
    ...approval,
    staffExpiresAt: Date.now() + 3600000,
  });
  const room = await post(
    applicant,
    "/api/classrooms",
    { action: "create", name: "Individual study", individual: true },
    201,
  );
  const path = "/api/classrooms/" + room.id;
  const join = () =>
    post(learner, "/api/classrooms", { action: "join", code: room.code });
  await Promise.all([join(), join()]);
  const detail = async () => (await request(path, { user: applicant })).room;
  const pending = await detail();
  assert.equal(pending.capacity, 1);
  assert.equal(pending.pendingMembers.length, 1);
  const member = {
    studentId: student.id,
    joinedAt: pending.pendingMembers[0].joinedAt,
  };
  await post(applicant, path + "/members", { action: "approve", ...member });
  await request(path, { user: learner });
  const removal = { action: "remove", ...member };
  await post("teacher2", path + "/members", removal, 403);
  await post(applicant, path + "/members", removal);
  await request(path, { user: learner, status: 403 });
  await join();
  await post(applicant, path + "/members", removal, 409);
  const teacherKey = storagePrefix + "user:" + teacher.id;
  const stored = JSON.parse(values.get(teacherKey));
  assert.ok(stored.staffExpiresAt > Date.now());
  values.set(
    teacherKey,
    JSON.stringify({ ...stored, staffExpiresAt: Date.now() - 1 }),
  );
  await request(path, { user: applicant, status: 403 });
  assert.equal(
    (await request("/api/auth/me", { user: applicant })).user.role,
    "student",
  );
  const read = async () =>
    (await request(users + "?email=" + student.email, { user: "admin" })).user;
  const update = (lifecycle, revision, status) =>
    post(
      "admin",
      users,
      {
        lifecycle,
        ...(lifecycle==="recovery"?{password:adminPassword,confirmed:true,confirmEmail:student.email,reason:"Recovery test request"}:{}),
        revision,
        email: student.email,
        targetAccountId: student.id,
      },
      status,
      adminId,
    );
  const revision = (await read()).revision;
  await update("suspend", revision);
  assert.equal((await request("/api/auth/me", { user: learner })).user, null);
  await update("reinstate", revision, 409);
  await update("reinstate", (await read()).revision);
  assert.equal((await request("/api/auth/me", { user: learner })).user, null);
  await update("recovery", (await read()).revision);
  console.log(
    "PASS: instructor correction and independent review, concurrent enrollment, removal, stale sessions and recovery.",
  );
}
