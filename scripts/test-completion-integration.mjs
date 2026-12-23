import assert from "node:assert/strict";

export async function testCompletionIntegration({
  request,
  registerAccount,
  values,
  expirations,
  storagePrefix,
  emailMessages,
  student,
  room,
  examResult,
}) {
  const archiveAccount = await registerAccount("history-student", {
    name: "History Fixture Learner",
    email: "history-student@example.test",
    password: "history-fixture-password",
    role: "student",
    preferredExam: "sat",
  });
  const parent = await registerAccount("completion-parent", {
    name: "Completion Fixture Parent",
    email: "completion-parent@example.test",
    password: "completion-parent-password",
    role: "parent",
    preferredExam: "sat",
  });
  await request("/api/exams/history", { user: "guest", status: 401 });
  await request("/api/exams/history", { user: "teacher", status: 403 });
  await request("/api/exams/history", { user: "parent", status: 403 });
  const records = Array.from({ length: 26 }, (_, index) => {
    const record = structuredClone(examResult);
    record.id = `history-fixture-${String(index).padStart(2, "0")}`;
    record.startedAt = new Date(
      Date.UTC(2026, 10, index + 1, 10),
    ).toISOString();
    record.completedAt = new Date(
      Date.UTC(2026, 10, index + 1, 11),
    ).toISOString();
    record.modules[0].review[0].passage = `Archive fixture passage ${index}\nSecond paragraph.`;
    const archivedMistake = record.modules
      .flatMap((module) => module.review)
      .find((item) => item.section === "rw" && !item.isCorrect && item.passage?.trim());
    assert.ok(archivedMistake, "The fixture needs a missed passage question.");
    archivedMistake.prompt = `Archived reading fixture question ${index}`;
    return record;
  });
  await request("/api/exams/history", {
    method: "POST",
    user: "history-student",
    requestOrigin: "https://attacker.example",
    status: 403,
    body: { records: [records[0]] },
  });
  assert.equal(
    (await request("/api/exams/history", { user: "history-student" })).total,
    0,
  );
  for (let offset = 0; offset < records.length; offset += 10) {
    const batch = records.slice(offset, offset + 10);
    assert.equal(
      (
        await request("/api/exams/history", {
          method: "POST",
          user: "history-student",
          body: { records: batch },
        })
      ).archived,
      batch.length,
    );
  }
  await request("/api/exams/history", {
    method: "POST",
    user: "history-student",
    status: 400,
    body: { records: [records[0], records[0]] },
  });
  await request("/api/exams/history", {
    method: "POST",
    user: "history-student",
    status: 400,
    body: { records: [{ id: "invalid" }] },
  });
  await request("/api/exams/history?limit=0", {
    user: "history-student",
    status: 400,
  });
  await request("/api/exams/history?cursor=missing", {
    user: "history-student",
    status: 400,
  });
  const first = await request("/api/exams/history", {
    user: "history-student",
  });
  const second = await request(
    "/api/exams/history?cursor=" + first.nextCursor,
    { user: "history-student" },
  );
  assert.equal(first.total, 26);
  assert.equal(first.records.length, 20);
  assert.equal(second.records.length, 6);
  assert.equal(second.nextCursor, null);
  assert.equal(
    second.records.at(-1).modules[0].review[0].passage,
    "Archive fixture passage 0\nSecond paragraph.",
  );
  assert.ok(
    !(await request("/api/exams/history", { user: "student" })).records.some(
      (result) => result.id.startsWith("history-fixture-"),
    ),
    "Saved exam histories are account scoped.",
  );
  const migrated = { ...archiveAccount.data, mockExams: records };
  await request("/api/workspace", {
    method: "PUT",
    user: "history-student",
    body: { data: migrated },
  });
  const cached = await request("/api/workspace", { user: "history-student" });
  assert.ok(cached.data.mockExams.length <= 20);
  await request("/api/workspace", {
    method: "PUT",
    user: "history-student",
    body: { data: { ...cached.data, mockExams: [] } },
  });
  assert.equal(
    (await request("/api/exams/history", { user: "history-student" })).total,
    26,
    "Restoring a workspace cannot silently discard completed exams.",
  );
  for (const key of values.keys())
    if (
      key.startsWith(storagePrefix + "exam-history-") &&
      key.includes(archiveAccount.user.id)
    )
      assert.equal(
        expirations.has(key),
        false,
        "Completed exam records and indexes must not expire.",
      );
  const ownHistory = await request("/api/exams/history?limit=50", {
    user: "student",
  });
  assert.ok(
    ownHistory.records.some((result) => result.id === examResult.id),
    "A completed exam is archived before the workspace save can be missed.",
  );
  values.delete(storagePrefix + "mock-exam:" + examResult.id);
  expirations.delete(storagePrefix + "mock-exam:" + examResult.id);
  assert.ok(
    (
      await request("/api/exams/history?limit=50", { user: "student" })
    ).records.some((result) => result.id === examResult.id),
    "Review survives deletion of the temporary exam session.",
  );

  // At least eleven starts behind one school IP must not exhaust another learner's account limit.
  for (let index = 0; index < 10; index++)
    await request("/api/exams", {
      method: "POST",
      user: "history-student",
      status: 201,
      ip: "203.0.113.71",
      body: { action: "start", format: "compact" },
    });
  await request("/api/exams", {
    method: "POST",
    user: "history-student",
    status: 429,
    ip: "203.0.113.71",
    body: { action: "start", format: "compact" },
  });
  await request("/api/exams", {
    method: "POST",
    user: "pending-student",
    status: 201,
    ip: "203.0.113.71",
    body: { action: "start", format: "compact" },
  });

  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: { kind: "parent", action: "request", email: "student@example.test" },
  });
  const reminder = {
    kind: "parent",
    action: "resend",
    targetId: student.user.id,
  };
  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: reminder,
    status: 429,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    body: reminder,
    status: 403,
  });
  const consentKey =
    storagePrefix + "consent-links:v1:parent:" + student.user.id;
  const list = JSON.parse(values.get(consentKey));
  list.find((link) => link.actorId === parent.user.id).lastEmailAttemptAt =
    new Date(Date.now() - 61000).toISOString();
  values.set(consentKey, JSON.stringify(list));
  const before = emailMessages.length;
  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: reminder,
  });
  assert.equal(emailMessages.length, before + 1);
  assert.deepEqual(emailMessages.at(-1).to, ["student@example.test"]);
  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: reminder,
    status: 429,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    body: { kind: "parent", action: "approve", permissions:{scores:true,activity:true,calendar:true,attendance:false,assignments:false}, requesterId: parent.user.id },
  });
  let links = await request("/api/consent-links?kind=parent", {
    user: "completion-parent",
  });
  const link = () => links.links.find((item) => item.id === student.user.id);
  assert.equal(
    link().shareAssignments,
    false,
    "Existing aggregate approval does not imply assignment sharing.",
  );
  assert.equal(link().assignments, undefined);
  assert.ok(
    link().progress.completedExams > 0,
    "Parent progress includes permanently saved completed exams.",
  );
  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: {
      kind: "parent",
      action: "assignment-sharing",
      requesterId: parent.user.id,
      shareAssignments: true,
    },
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    requestOrigin: "https://attacker.example",
    body: {
      kind: "parent",
      action: "assignment-sharing",
      requesterId: parent.user.id,
      shareAssignments: true,
    },
    status: 403,
  });
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    body: {
      kind: "parent",
      action: "assignment-sharing",
      requesterId: parent.user.id,
      shareAssignments: true,
    },
  });
  links = await request("/api/consent-links?kind=parent", {
    user: "completion-parent",
  });
  assert.equal(link().shareAssignments, true);
  assert.ok(link().assignments.length > 0);
  assert.ok(link().assignments.every((item) => item.roomId === room.id));
  const allowed = new Set([
    "roomId",
    "roomName",
    "assignmentId",
    "title",
    "kind",
    "dueAt",
    "status",
    "submittedAt",
    "correct",
    "total",
    "accuracy",
    "extended",
    "summary",
  ]);
  assert.ok(link().assignments.every(item=>(item.extended===undefined||item.extended===true)&&item.summary===undefined),"A deadline extension never publishes instructor feedback.");
  assert.ok(
    link().assignments.every((item) =>
      Object.keys(item).every((key) => allowed.has(key)),
    ),
    "The parent projection omits answers, private feedback and other learners.",
  );
  const changeScope = async (scope, enabled) => {
    await request("/api/consent-links", {
      method: "POST",
      user: "student",
      body: { kind: "parent", action: "sharing", requesterId: parent.user.id, scope, enabled },
    });
    links = await request("/api/consent-links?kind=parent", { user: "completion-parent" });
  };
  assert.equal(link().attendance, undefined);
  assert.ok(link().assignments.some((item) => item.total > 0));
  await changeScope("scores", false);
  assert.ok(link().assignments.length > 0);
  assert.ok(link().assignments.every(({ correct, total, accuracy }) =>
    correct === null && total === null && accuracy === null));
  await changeScope("attendance", true);
  assert.deepEqual(link().attendance, [
    { roomName: "Integration SAT Classroom", date: "2026-10-27", status: "present" },
  ]);
  await changeScope("attendance", false);
  assert.equal(link().attendance, undefined);
  await changeScope("scores", true);
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    body: {
      kind: "parent",
      action: "assignment-sharing",
      requesterId: parent.user.id,
      shareAssignments: false,
    },
  });
  links = await request("/api/consent-links?kind=parent", {
    user: "completion-parent",
  });
  assert.equal(link().assignments, undefined);
  await request("/api/consent-links", {
    method: "POST",
    user: "student",
    body: { kind: "parent", action: "revoke", requesterId: parent.user.id },
  });
  links = await request("/api/consent-links?kind=parent", {
    user: "completion-parent",
  });
  assert.equal(link().progress, undefined);
  await request("/api/consent-links", {
    method: "POST",
    user: "completion-parent",
    body: {
      kind: "parent",
      action: "forget-inactive",
      targetId: student.user.id,
    },
  });
  assert.deepEqual(
    (
      await request("/api/consent-links?kind=parent", {
        user: "completion-parent",
      })
    ).links,
    [],
  );
  assert.equal(
    JSON.parse(values.get(consentKey)).find(
      (item) => item.actorId === parent.user.id,
    ).status,
    "revoked",
    "Removing a request from view cannot undo the learner's refusal.",
  );
  console.log(
    "PASS: permanent exam history beyond recent cache, import/restore preservation, school-IP isolation, invitation resend, explicit assignment sharing and revocation.",
  );
  return { archiveAccount, parent };
}
