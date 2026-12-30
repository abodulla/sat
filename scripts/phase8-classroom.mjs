import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { checkLayout } from "./phase7-layout.mjs";

// Reuse the Phase 6 teaching identities and the Phase 7 loopback tutor.
// This is a disposable metered fixture. It never touches the default plan.
async function exhaustFreeTutor(api, learner, accountId) {
  const catalog = "/api/admin/commercial";
  const planId = "classroom-free";
  const reason = "Isolated classroom release check";
  await api(
    "admin",
    catalog,
    {
      action: "publish-plan",
      planId,
      tier: "Free",
      roles: ["student"],
      name: "Classroom free fixture",
      description: reason,
      reason,
      active: true,
      durationDays: 2,
      expectedRevision: (await api("admin", catalog)).revision,
      benefits: {
        "ai.tutoring": {
          enabled: true,
          limit: { count: 1, window: "assignment" },
        },
      },
    },
    200,
    "PUT",
  );
  const { access } = await api(
    "admin",
    catalog + "/account",
    {
      action: "assign-plan",
      accountId,
      planId,
      planVersion: 1,
      expectedRevision: 0,
      source: "manual",
      reason,
    },
    200,
    "PUT",
  );
  assert.equal(access.activePlan.tier, "Free");
  const tutor = (status) =>
    api(
      learner,
      "/api/tutor",
      {
        message: "What does the distributive property do?",
        requestId: randomUUID(),
      },
      status,
    );
  assert.equal((await tutor(200)).mode, "ai");
  assert.equal((await tutor(429)).code, "usage_limit");
}

export async function classroomRelease({
  request,
  api,
  ids,
  base,
  cookieJars,
  owner,
  author,
  reader,
  peer,
  excluded,
  mode,
}) {
  const learner = ids[author];
  if (mode === availableWorkspaceModes.at(-1)) await exhaustFreeTutor(api, author, learner);
  const usage = async () =>
    (await api(author, "/api/account/study-access")).usage.tutor;
  const before = await usage();
  assert.equal(before.remaining, 0);

  const name = "Release check " + mode;
  const { id: room, code } = await api(
    owner,
    "/api/classrooms",
    { action: "create", name },
    201,
  );
  const path = "/api/classrooms/" + room;
  const view = async (user) => (await api(user, path)).room;
  const post = (body, status) => api(owner, path + "/instructor", body, status);
  for (const user of [author, reader, excluded]) {
    await api(user, "/api/classrooms", { action: "join", code });
    await api(user, path, undefined, 403);
    await api(owner, path + "/members", {
      action: "approve",
      studentId: ids[user],
    });
  }
  const race = async (fn) => {
    const [one, two] = await Promise.all([fn(), fn()]);
    assert.deepEqual(one, two);
    return one;
  };
  await race(() => api(author, "/api/classrooms", { action: "join", code }));
  assert.equal(
    (await view(owner)).members.filter((m) => m.id === learner).length,
    1,
  );
  const iso = (hours) => new Date(Date.now() + hours * 3600000).toISOString();
  const attendance = {
    studentId: ids[reader],
    date: iso(-24).slice(0, 10),
    status: "absent",
    expected: "clear",
    note: "Private attendance note",
  };
  await api(owner, path + "/attendance", attendance);
  assert.deepEqual((await view(author)).attendance, []);
  const [mark] = (await view(reader)).attendance;
  assert.equal(mark.status, "absent");
  assert.equal(mark.note, "");

  const group = async (label, members) => {
    const current = (await api(owner, "/api/lessons")).rooms.find(
      (r) => r.id === room,
    );
    const result = await api(owner, "/api/lessons", {
      room,
      revision: current.revision,
      action: "group",
      name: label,
      capacity: 5,
      slotTime: iso(1),
      members,
    });
    return result.rooms.find((r) => r.id === room).groups.at(-1).id;
  };
  const recipients = [learner, ids[reader]].sort();
  const groups = [
    await group("First group", [learner]),
    await group("Second group", recipients),
  ];
  const spec = {
    title: "Overlapping groups " + mode,
    operation: randomUUID(),
    count: 2,
    durationMinutes: 10,
    section: "math",
    difficulty: "all",
    kind: "assignment",
    dueAt: iso(48),
    withholdSolutions: true,
    materialsDeclaration: "original",
    delivery: {
      groups,
      individuals: [learner],
      preview: recipients,
      attempts: 1,
      minutes: 5,
      accommodations: [learner],
      parallel: true,
    },
  };
  const create = (input, status) =>
    api(owner, path + "/assignments", input, status);
  const { confirmation, forms } = await create({ ...spec, preview: true });
  const publish = { ...spec, confirmation };
  const { id: assignmentId } = await race(() => create(publish, 201));
  await create({ ...publish, title: "Changed draft" }, 409);
  const assigned = (await view(owner)).assignments;
  assert.equal(assigned.length, 1);
  assert.deepEqual(assigned[0].rules.recipients, recipients);
  const extension = {
    action: "extend",
    assignmentId,
    learnerId: learner,
    expectedDue: spec.dueAt,
    deadline: iso(72),
  };
  await post(extension);
  await post(extension, 409);
  assert.equal((await view(reader)).assignments[0].dueAt, spec.dueAt);
  const attempt = (input, status) =>
    api(author, path + "/attempt", { assignmentId, ...input }, status);
  const started = await attempt({ action: "start" });
  assert.equal(started.assignment.dueAt, extension.deadline);
  assert.equal(started.assignment.durationMinutes, 15);
  const submit = () =>
    attempt({
      action: "submit",
      answers: started.questions.map((q) => ({ id: q.id, answer: -1 })),
    });
  const { submission } = await race(submit);
  assert.deepEqual(submission.review, []);
  assert.equal(submission.correct, 0);
  const submissionId = submission.id;
  const feedback = "Review the algebra steps in your notebook.";
  await api(owner, path + "/feedback", {
    submissionId,
    feedback,
    expectedFeedbackRevision: null,
  });
  const privateNote = "Instructor note for private review";
  await post({
    action: "save-note",
    submissionId,
    text: privateNote,
    revision: null,
  });
  assert.ok(!JSON.stringify(await submit()).includes(feedback));
  assert.ok(!JSON.stringify(await view(author)).includes(feedback));
  const report = path + "/learning-report?attempts=1";
  await api(peer, report, undefined, 403);
  await request(path + "/report", {
    user: owner,
    expectedAccountId: ids[peer],
    status: 409,
  });
  const held = await api(owner, report);
  assert.equal(held.mode, mode);
  assert.equal(held.withheld, 1);
  assert.deepEqual(held.attempts, []);
  assert.equal(held.assigned, 2);
  const release = { action: "release", assignmentId, expectedRelease: null };
  await api(peer, path + "/instructor", release, 403);
  await race(() => post(release));
  const released = (await submit()).submission;
  assert.equal(released.id, submissionId);
  assert.equal(released.review.length, 2);
  assert.equal(released.teacherFeedback, feedback);
  assert.ok(!JSON.stringify(await view(author)).includes(privateNote));
  const graded = await api(owner, report);
  assert.deepEqual(
    graded.attempts.map((a) => a.id),
    [submissionId],
  );
  assert.deepEqual(graded.accuracy, { correct: 0, total: 2 });
  assert.ok(!JSON.stringify(graded).includes(privateNote));
  const follow = {
    action: "follow-up",
    assignmentId,
    expectedRecipients: recipients,
  };
  await post({ ...follow, expectedRecipients: [learner] }, 409);
  const { id: next } = await race(() => post(follow));
  const teacher = await view(owner);
  assert.equal(teacher.assignments.length, 2);
  assert.equal(teacher.submissions.length, 1);
  const task = teacher.assignments.find((a) => a.id === next);
  assert.equal(task.followUpOf, assignmentId);
  assert.deepEqual(task.rules.recipients, recipients);
  assert.ok(
    !task.questionIds.some((id) => forms.flat().some((q) => q.id === id)),
  );
  assert.equal(
    (await view(author)).assignments.find((a) => a.id === next).durationMinutes,
    15,
  );
  assert.deepEqual((await view(excluded)).assignments, []);
  assert.deepEqual(await usage(), before);
  console.log(
    "PASS",
    mode,
    "Q05 Free exhaustion, replayed membership, overlapping groups, isolated releases, grade and follow-up",
  );

  if (process.env.SAT_BROWSER_TESTS !== "1") return;
  const { exercise } = await import("./phase4-browser.mjs");
  await exercise(
    { base, cookieJars, mode },
    async function gradeRelease({ open }) {
      const teacher = await open(owner, "instructor-gradebook");
      await teacher
        .locator("#role-classroom-selection")
        .selectOption({ label: name });
      await teacher
        .locator(".gradebook-filters select")
        .nth(1)
        .selectOption(assignmentId);
      const rows = teacher.locator(".gradebook-table tbody");
      await rows.getByText("0/2", { exact: true }).waitFor();
      await rows.getByText("Pending", { exact: true }).waitFor();
      assert.equal(await rows.locator("tr").count(), 2);
      await checkLayout(
        teacher,
        "classroom-release",
        teacher.locator(".gradebook-export"),
      );
      const activities = await open(owner, "instructor-assignments");
      await activities
        .locator("#role-classroom-selection")
        .selectOption({ label: name });
      await activities
        .locator(".role-operation-assignment")
        .filter({
          has: activities.getByRole("heading", {
            name: spec.title,
            exact: true,
          }),
        })
        .getByRole("button", { name: "Open activity" })
        .press("Enter");
      const publishAgain = activities
        .locator("#classroom-assignment-" + assignmentId)
        .getByRole("button", { name: "Publish fresh follow-up" });
      const [response] = await Promise.all([
        activities.waitForResponse(
          (r) =>
            r.url() === base + path + "/instructor" &&
            r.request().method() === "POST",
        ),
        publishAgain.press("Enter"),
      ]);
      assert.deepEqual(
        response.request().postDataJSON().expectedRecipients,
        recipients,
      );
      assert.equal((await response.json()).id, next);
      assert.equal((await view(owner)).assignments.length, 2);
      const student = await open(author, "student-assignments");
      await student
        .locator('article[data-assignment-id="' + assignmentId + '"]')
        .getByRole("button", { name: /Review answers/ })
        .press("Enter");
      const review = student.locator("#student-classroom-review");
      await review.getByText(feedback, { exact: false }).first().waitFor();
      assert.ok(!(await review.innerText()).includes(privateNote));
    },
  );
}
