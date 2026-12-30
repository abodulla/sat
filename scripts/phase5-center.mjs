import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import { checkLayout } from "./phase5-layout.mjs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import { approveFixtureCenter } from "./test-center-review.mjs";

// Production HTTP routes with isolated accounts. No writes directly into classroom storage.
export async function verifyCenter({
  request,
  registerAccount,
  base,
  cookieJars,
  gate,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const center = "report-center",
    teacher = "report-teacher",
    staff = "report-scheduler",
    parent = "report-guardian";
  const learners = [1, 2, 3, 4].map((i) => "report-learner-" + i);
  const ids = {
    admin: (await request("/api/auth/me", { user: "admin" })).user.id,
  };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, expectedAccountId: ids[user], body, status, method });
  for (const user of [center, teacher, staff, parent, ...learners]) {
    const email = user + "@example.test";
    const account = await registerAccount(user, {
      name: "Test " + user,
      email,
      role: user === center ? "center" : user === parent ? "parent" : "student",
      password: "isolated-academic-test",
      preferredExam: "sat",
    });
    ids[user] = account.user.id;
    if (user === teacher || user === staff)
      await call("admin", "/api/admin/users", {
        email,
        role: "instructor",
        reason: "Academic reporting test",
      });
  }
  await approveFixtureCenter(request, center, ids[center]);
  await call(center, "/api/consent-links", {
    action: "request",
    kind: "center",
    email: teacher + "@example.test",
  });
  await call(teacher, "/api/consent-links", {
    action: "approve",
    kind: "center",
    requesterId: ids[center],
  });
  const staffReview = "/api/center/review?staff=1&target=" + ids[center];
  const evidence = {
    staffId: ids[teacher],
    action: "submit",
    expected: "initial",
    text: "Fictional staff record",
    confirmed: true,
  };
  await call(
    center,
    staffReview,
    { ...evidence, staffId: ids[learners[0]] },
    403,
  );
  const pendingStaff = (await call(center, staffReview, evidence)).staff[0];
  assert.equal(pendingStaff.status, "pending");
  const approve = {
    ...evidence,
    expected: pendingStaff.revision,
    action: "approve",
  };
  await call(center, staffReview, approve, 403);
  assert.equal(
    (await call("admin", staffReview, approve)).staff[0].status,
    "verified",
  );
  await call("admin", staffReview, approve, 409);
  await call(center, "/api/account/report", {}, 403);
  const { proposal } = await call(
    center,
    "/api/center/classrooms",
    {
      action: "propose",
      name: "Academic reporting workshop",
      instructorId: ids[teacher],
      idempotencyKey: randomUUID(),
    },
    201,
  );
  const room = proposal.id;
  await call(teacher, "/api/center/instructor-proposals", {
    action: "approve",
    proposalId: room,
    scopes: ["reporting", "attendance", "enrollment", "schedule"],
  });
  const branchId = randomUUID(),
    other = randomUUID();
  for (const [id, name] of [
    [branchId, "North"],
    [other, "West"],
  ])
    await call(center, "/api/center/rooms", {
      action: "addBranch",
      name: name + " branch",
      location: name,
      id,
    });
  await call(center, "/api/center/rooms", {
    action: "place",
    id: room,
    branchId,
  });
  const url = "/api/classrooms/" + room;
  const { code } = (await call(teacher, url)).room;
  for (const user of learners) {
    await call(user, "/api/classrooms", {
      action: "join",
      code,
      centerConsent: { centerId: ids[center], version: 1 },
    });
    await call(teacher, url + "/members", {
      action: "approve",
      studentId: ids[user],
    });
  }
  const settings = "/api/center/updates?preferences=1";
  const pref = { branchId, revision: "initial", horizon: 30 };
  await call(teacher, settings, pref, 403);
  await call(center, settings, { ...pref, branchId: randomUUID() }, 403);
  await call(center, settings, pref);
  await call(center, settings, { ...pref, horizon: 14 }, 409);
  assert.deepEqual(
    (await call(center, settings)).branches.map((b) => b.horizon),
    [30, 7],
  );
  const board = "/api/center/updates?room=" + room;
  const cancelled = [];
  for (let day = 1; day <= 4; day++) {
    const start = Date.now() + day * 86400000;
    const { event } = await call(teacher, url + "/events", {
      action: "create",
      kind: "lesson",
      title: "Reporting session",
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + 3600000).toISOString(),
    });
    await call(teacher, url + "/events", { action: "delete", id: event.id });
    cancelled.push(event.id);
  }
  const audience = await call(center, board);
  assert.deepEqual(
    audience.sessions.map((s) => s.id),
    [...cancelled].reverse(),
  );
  assert.deepEqual(audience.counts, { class: 4, staff: 1 });
  const bulletin = {
    kind: "bulletin",
    revision: audience.revision,
    approved: true,
    body: "Bring a calculator to the next workshop.",
    audience: "class",
  };
  await call(teacher, board, bulletin, 403);
  await call(center, board, { ...bulletin, approved: false }, 409);
  await call(center, board, bulletin);
  await call(center, board, bulletin);
  await call(
    center,
    board,
    { ...bulletin, body: "Different second bulletin" },
    409,
  );
  const cancellation = {
    ...bulletin,
    kind: "cancellation",
    sessionId: cancelled[0],
    body: "Thursday session cancelled.",
    audience: "staff",
  };
  await call(center, board, { ...cancellation, sessionId: randomUUID() }, 409);
  await Promise.all([
    call(center, board, cancellation),
    call(center, board, cancellation),
  ]);
  await call(center, board, cancellation);
  await call(
    center,
    board,
    { ...cancellation, body: "Thursday session cancelled!" },
    409,
  );
  for (const [user, kind] of [
    [teacher, "cancellation"],
    [learners[0], "bulletin"],
  ]) {
    const inbox = await call(user, board);
    assert.deepEqual(
      inbox.notices.map((n) => n.kind),
      [kind],
    );
    assert.doesNotMatch(
      JSON.stringify(inbox),
      /recipients|counts|report-learner/,
    );
  }
  await call(center, board, { ...cancellation, sessionId: cancelled[1] });
  const deliveries = (await call(teacher, board)).notices;
  assert.equal(deliveries.length, 2);
  assert.equal(new Set(deliveries.map((n) => n.startsAt)).size, 2);
  assert.ok(deliveries.every((n) => n.body === cancellation.body));
  await call(center, "/api/consent-links", {
    action: "request",
    kind: "center",
    email: staff + "@example.test",
  });
  await call(staff, "/api/consent-links", {
    action: "approve",
    kind: "center",
    requesterId: ids[center],
  });
  const desk = "/api/center/classrooms/" + room;
  const delegate = async (scopes, branch, status = 200) => {
    const { classroom } = await call(center, desk);
    return call(
      center,
      desk,
      {
        action: "staff",
        staffId: ids[staff],
        branchId: branch,
        scopes,
        expectedRevision: classroom.revision,
      },
      status,
    );
  };
  await delegate(["schedule"], other, 409);
  await delegate(["schedule"], branchId);
  const duty = (await call(staff, "/api/center/staff")).duties[0];
  assert.deepEqual((await call(staff, board)).notices, []);
  await call(staff, "/api/center/staff", {
    action: "accept-duty",
    roomId: room,
    grantId: duty.grantId,
  });
  assert.deepEqual(
    (await call(staff, board)).notices,
    [],
    "A new delegate cannot inherit older notices",
  );
  const recipients = await call(center, board);
  assert.deepEqual(recipients.counts, { class: 4, staff: 2 });
  const update = {
    ...cancellation,
    sessionId: cancelled[2],
    body: "Friday session cancelled.",
  };
  await call(center, board, update, 409);
  const confirmed = { ...update, revision: recipients.revision };
  await call(center, board, confirmed);
  assert.equal((await call(staff, board)).notices[0].body, update.body);
  await call(staff, settings, pref, 403);
  await call(staff, "/api/account/report", { classroomId: room }, 403);
  const paused = gate(ids[center], undefined, "academy-room:" + room);
  const delayed = call(
    center,
    board,
    {
      ...confirmed,
      sessionId: cancelled[3],
      body: "Stale staff cancellation.",
    },
    409,
  );
  try {
    for (let i = 0; i < 500 && !paused.heldAt; i++) await delay(10);
    assert.ok(
      paused.heldAt,
      "Pause the cancellation immediately before the final roster read",
    );
    await delegate([], branchId);
  } finally {
    paused.release();
  }
  await delayed;
  assert.ok(
    !(await call(teacher, board)).notices.some(
      (n) => n.body === "Stale staff cancellation.",
    ),
  );
  await call(
    center,
    board,
    { ...confirmed, body: "Obsolete staff audience" },
    409,
  );
  assert.deepEqual((await call(staff, board)).notices, []);
  const proposals = "/api/center/classrooms";
  const proposed = async (branchId, status = 201) =>
    call(
      center,
      proposals,
      {
        action: "propose",
        name: "Pending branch workshop",
        instructorId: ids[teacher],
        branchId,
        idempotencyKey: randomUUID(),
      },
      status,
    );
  await proposed(randomUUID(), 403);
  const northProposal = (await proposed(branchId)).proposal;
  const westProposal = (await proposed(other)).proposal;
  assert.equal(northProposal.proposedBranch.id, branchId);
  assert.equal(westProposal.proposedBranch.id, other);
  await call(center, proposals, {
    action: "withdraw",
    proposalId: westProposal.id,
  });
  const pendingNorth = async () =>
    (await call(center, proposals)).proposals.filter(
      (p) =>
        p.status === "pending" &&
        p.connectionApproved &&
        p.proposedBranch?.id === branchId,
    );
  assert.equal((await pendingNorth()).length, 1);
  for (const path of [settings, proposals, board]) {
    await request(path, {
      user: center,
      expectedAccountId: ids[staff],
      status: 409,
    });
  }
  const edit = (user, input, status = 200) =>
    call(user, settings, { centerId: ids[center], branchId, ...input }, status);
  const ownerRevision = async () =>
    (await call(center, settings)).branches.find((b) => b.id === branchId)
      .revision;
  const grant = async (expiresAt, status = 200) =>
    edit(
      center,
      {
        action: "grant",
        revision: await ownerRevision(),
        staffId: ids[staff],
        expiresAt,
      },
      status,
    );
  const revoke = async () =>
    edit(center, {
      action: "revoke",
      revision: await ownerRevision(),
      staffId: ids[staff],
    });
  await edit(
    center,
    {
      action: "grant",
      revision: await ownerRevision(),
      staffId: ids[center],
      expiresAt: Date.now() + 60000,
    },
    403,
  );
  await grant(Date.now() - 1, 400);
  await grant(Date.now() + 60000);
  const invitation = (await call(staff, settings)).branches;
  assert.equal(invitation.length, 1);
  assert.equal(invitation[0].horizon, undefined);
  const revision = invitation[0].revision;
  await edit(staff, { revision, horizon: 7 }, 403);
  await edit(
    staff,
    {
      revision,
      action: "grant",
      staffId: ids[staff],
      expiresAt: Date.now() + 120000,
    },
    403,
  );
  await edit(staff, { revision, action: "accept" });
  const allowed = { revision: await ownerRevision(), horizon: 14 };
  await edit(staff, { ...allowed, branchId: other }, 403);
  await edit(staff, { ...allowed, centerId: ids[teacher] }, 403);
  await edit(staff, { ...allowed, action: "revoke", staffId: ids[staff] }, 403);
  await edit(teacher, allowed, 403);
  const competing = await Promise.all([
    edit(staff, allowed, [200, 409]),
    edit(center, { ...allowed, horizon: 30 }, [200, 409]),
  ]);
  assert.equal(competing.filter((r) => r.branches).length, 1);
  await edit(staff, allowed, 409);
  await edit(staff, { revision: await ownerRevision(), horizon: 30 });
  const stale = { revision: await ownerRevision(), horizon: 14 };
  await revoke();
  await edit(staff, stale, 403);
  assert.deepEqual((await call(staff, settings)).branches, []);
  // Leave time for the revision read, grant, invitation read and acceptance
  // even when Chromium is running in another worker.
  await grant(Date.now() + 5000);
  const expiring = (await call(staff, settings)).branches[0];
  await edit(staff, { revision: expiring.revision, action: "accept" });
  assert.equal((await call(staff, settings)).branches[0].accepted, true);
  await delay(Math.max(0, expiring.expiresAt - Date.now() + 1));
  await edit(staff, { revision: await ownerRevision(), horizon: 7 }, 403);
  assert.deepEqual((await call(staff, settings)).branches, []);
  await revoke();
  console.log(
    "PASS P57/P65: two branches, account isolation, independent acceptance, concurrent edits, expiry and revocation",
  );
  const orientation = "/api/center/updates?student=" + ids[learners[0]];
  await call(parent, orientation, undefined, 403);
  await call(parent, "/api/consent-links", {
    kind: "parent",
    action: "request",
    email: learners[0] + "@example.test",
  });
  await call(learners[0], "/api/consent-links", {
    kind: "parent",
    action: "approve",
    requesterId: ids[parent],
    permissions: {
      scores: false,
      assignments: false,
      activity: false,
      calendar: true,
      attendance: false,
    },
  });
  assert.equal(
    (await call(parent, orientation)).entries[0].branch,
    "North branch",
  );
  const entry = (await call(parent, orientation)).entries[0];
  const check = {
    key: entry.key,
    revision: entry.revision,
    index: 1,
    done: true,
  };
  await call(parent, orientation, check);
  assert.deepEqual((await call(parent, orientation)).entries[0].tasks, [
    false,
    true,
    false,
  ]);
  await call(parent, orientation, check, 409);
  if (process.env.SAT_BROWSER_TESTS === "1")
    await (
      await import("./phase5-booking.mjs")
    ).verifyBooking({
      call,
      base,
      cookieJars,
      parent,
      center,
      teacher,
      room,
      learners,
      orientation,
    });
  await call(
    parent,
    "/api/center/updates?student=" + ids[learners[1]],
    undefined,
    403,
  );
  await call(learners[0], "/api/consent-links", {
    kind: "parent",
    action: "sharing",
    requesterId: ids[parent],
    scope: "calendar",
    enabled: false,
  });
  await call(parent, orientation, undefined, 403);
  await call(parent, orientation, check, 403);
  await call(learners[0], "/api/consent-links", {
    kind: "parent",
    action: "sharing",
    requesterId: ids[parent],
    scope: "calendar",
    enabled: true,
  });
  const beforeRemoval = (await call(parent, orientation)).entries[0];
  const studentId = ids[learners[0]];
  const { joinedAt } = (await call(teacher, url)).room.members.find(
    (m) => m.id === studentId,
  );
  await call(teacher, url + "/members", {
    action: "remove",
    studentId,
    joinedAt,
  });
  assert.deepEqual((await call(parent, orientation)).entries, []);
  await call(
    parent,
    orientation,
    { ...check, revision: beforeRemoval.revision },
    403,
  );
  assert.deepEqual((await call(learners[0], board)).notices, []);
  await call(learners[0], "/api/classrooms", {
    action: "join",
    code,
    centerConsent: { centerId: ids[center], version: 1 },
  });
  await call(teacher, url + "/members", { action: "approve", studentId });
  const renewed = (await call(parent, orientation)).entries[0];
  assert.notEqual(renewed.key, beforeRemoval.key);
  assert.deepEqual(renewed.tasks, [false, false, false]);
  assert.deepEqual((await call(learners[0], board)).notices, []);
  console.log(
    "PASS: branch preferences, classroom and staff targeting, weekly and cancellation deduplication, orientation calendar withdrawal",
  );
  await call(teacher, url + "/attendance", {
    studentId: ids[learners[0]],
    date: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
    status: "present",
  });
  const input = {
    title: "One point quiz",
    kind: "quiz",
    count: 1,
    difficulty: "all",
    section: "rw",
    durationMinutes: 10,
    operation: randomUUID(),
    materialsDeclaration: "original",
    withholdSolutions: true,
    delivery: {
      whole: true,
      attempts: 2,
      preview: learners.map((user) => ids[user]).sort(),
      minutes: 0,
    },
  };
  const { confirmation } = await call(teacher, url + "/assignments", {
    ...input,
    preview: true,
  });
  const { id: assignmentId } = await call(
    teacher,
    url + "/assignments",
    { ...input, confirmation },
    201,
  );
  const lesson = async (user, action, data) => {
    const { revision } = (await call(user, "/api/lessons")).rooms.find(
      (r) => r.id === room,
    );
    await call(user, "/api/lessons", { room, revision, action, ...data });
  };
  const correct = (submission, points) =>
    lesson(teacher, "score", {
      submission,
      correct: points,
      reason: "Verified answer by hand",
    });
  const submit = async (user) => {
    const { questions, round } = await call(user, url + "/attempt", {
      action: "start",
      assignmentId,
    });
    const { submission } = await call(user, url + "/attempt", {
      action: "submit",
      round,
      assignmentId,
      answers: [{ id: questions[0].id, answer: 0 }],
    });
    await correct(submission.id, 0);
    return submission.id;
  };
  const summary = async () =>
    (await call(center, "/api/consent-links?kind=center")).links
      .flatMap((l) => l.classrooms ?? [])
      .find((r) => r.id === room);
  const report = (status = 200, id = branchId) =>
    call(
      center,
      "/api/account/report",
      { branchId: id, classroomId: room },
      status,
    );
  const result = [];
  for (const user of learners) result.push(await submit(user));
  assert.equal(
    (await summary()).performance,
    null,
    "Withheld work stays private",
  );
  await report(403, other);
  await call(teacher, url + "/instructor", {
    action: "release",
    assignmentId,
    expectedRelease: null,
  });
  const mark = (index, state) =>
    lesson(teacher, "status", {
      student: ids[learners[index]],
      assignment: assignmentId,
      state,
      reason: "Check grade visibility",
    });
  await mark(2, "ungraded");
  await mark(3, "ungraded");
  assert.equal(
    (await summary()).performance,
    null,
    "Two graded learners stay private",
  );
  await mark(2, "normal");
  const verify = async (n) => {
    const s = await summary();
    assert.equal(s.branch.id, branchId);
    assert.equal(s.submissions, 4);
    assert.equal(s.attendance.recorded, 1);
    assert.equal(s.attendance.present, 1);
    assert.deepEqual(s.performance, {
      earned: n,
      possible: 3,
      accuracy: Math.round((100 * n) / 3),
      graded: 3,
      ungraded: 1,
    });
    const { csv } = await report();
    assert.doesNotMatch(csv, /report-learner|Verified answer by hand/);
    assert.ok(
      csv.includes(
        '"4","1","4","0","1","1","0","0","0","North branch","3","1","' +
          n +
          '","3","' +
          s.performance.accuracy +
          '"',
      ),
      csv,
    );
    return csv;
  };
  await verify(0);
  for (const mode of availableWorkspaceModes.toReversed()) {
    const path = "/api/account/role-experience?role=center";
    const { workspaceExperience: expectedWorkspaceExperience } = await call(
      center,
      path,
    );
    if (expectedWorkspaceExperience !== mode)
      await call(
        center,
        path,
        { workspaceExperience: mode, expectedWorkspaceExperience },
        200,
        "PUT",
      );
    await correct(result[0], 1);
    await verify(1);
    await correct(result[0], 1);
    const expected = await verify(1);
    if (process.env.SAT_BROWSER_TESTS === "1") {
      for (const user of [staff, teacher]) {
        const route = "/api/account/role-experience?role=instructor";
        const { workspaceExperience: previous } = await call(user, route);
        if (previous !== mode)
          await call(
            user,
            route,
            {
              workspaceExperience: mode,
              expectedWorkspaceExperience: previous,
            },
            200,
            "PUT",
          );
      }
      const { exercise } = await import("./phase4-browser.mjs");
      await exercise(
        { mode, base, cookieJars },
        async function centerPerformance({ open }) {
          const page = await open(center, "center-performance");
          const summary = page.getByRole("region", { name: "Released grades" });
          const points = summary
            .getByRole("status")
            .filter({ hasText: "1 of 3 points" });
          await points.waitFor();
          await page.reload();
          await points.waitFor();
          for (const width of [320, 375, 390, 768, 1366, 1600]) {
            await page.setViewportSize({ width, height: 880 });
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 2,
              ),
              "Performance overflow " + width,
            );
          }
          await page
            .getByRole("button", { name: "View and export report" })
            .press("Enter");
          await page
            .getByRole("combobox", { name: "Filter by branch" })
            .selectOption(branchId);
          await page
            .getByRole("combobox", { name: "Filter by classroom", exact: true })
            .selectOption(room);
          await points.waitFor();
          await checkLayout(
            page,
            "grade-report",
            page.getByRole("button", { name: "Export CSV", exact: true }),
          );
          const received = page.waitForEvent("download");
          await page
            .getByRole("button", { name: "Export CSV", exact: true })
            .press("Enter");
          assert.equal(
            await readFile(await (await received).path(), "utf8"),
            expected,
          );
          await page.goto("/?view=settings", { waitUntil: "domcontentloaded" });
          const active = page.getByRole("combobox", {
            name: "Active branch",
            exact: true,
          });
          await active.selectOption(branchId);
          const period = page.getByRole("combobox", {
            name: "Upcoming events on the branch overview",
          });
          const days = mode === "dynamic" ? "14" : "7";
          await checkLayout(page, "branch-settings", period);
          await period.selectOption(days);
          await page
            .getByRole("button", { name: "Save branch preference" })
            .press("Enter");
          await page
            .getByText("Planning period saved for North branch.")
            .waitFor();
          await page.reload();
          await active.selectOption(branchId);
          assert.equal(await period.inputValue(), days);
          const editorPage = async (p) => {
            await p
              .getByRole("combobox", { name: "Active branch", exact: true })
              .selectOption(ids[center] + "/" + branchId);
          };
          const planning = page
            .locator("details")
            .filter({
              has: page
                .locator("summary")
                .filter({ hasText: "Branch planning permissions" }),
            })
            .last();
          await planning.locator("summary").first().press("Enter");
          await planning
            .getByRole("combobox", { name: "Planning editor" })
            .selectOption(ids[staff]);
          await planning
            .getByRole("button", { name: "Invite planning editor" })
            .press("Enter");
          await page.getByText(/Planning invitation saved/).waitFor();
          const editor = await open(staff, "settings");
          await editorPage(editor);
          await editor
            .getByRole("button", { name: "Accept planning access" })
            .press("Enter");
          const editorPeriod = editor.getByRole("combobox", {
            name: "Upcoming events on the branch overview",
          });
          assert.equal(await editorPeriod.inputValue(), days);
          await editor.setViewportSize({ width: 320, height: 850 });
          await editorPeriod.selectOption("30");
          await editor
            .getByRole("button", { name: "Save branch preference" })
            .press("Enter");
          await editor
            .getByText("Planning period saved for North branch.")
            .waitFor();
          await editor.reload();
          await editorPage(editor);
          assert.equal(await editorPeriod.inputValue(), "30");
          await page.reload();
          await active.selectOption(branchId);
          assert.equal(await period.inputValue(), "30");
          await planning.locator("summary").first().press("Enter");
          await planning
            .getByRole("button", { name: "Revoke planning access" })
            .press("Enter");
          await page.getByText("Planning access revoked.").waitFor();
          await editor.reload();
          await editor
            .getByRole("heading", { name: "Account profile", exact: true })
            .waitFor();
          assert.deepEqual((await call(staff, settings)).branches, []);
          await period.selectOption(days);
          await page
            .getByRole("button", { name: "Save branch preference" })
            .press("Enter");
          await page
            .getByText("Planning period saved for North branch.")
            .waitFor();
          await page.goto("/?view=dashboard", {
            waitUntil: "domcontentloaded",
          });
          await page
            .getByRole("combobox", { name: "Filter by branch" })
            .selectOption(branchId);
          await page
            .getByText("0 events starting in the next " + days + " days")
            .waitFor();
          const branchSelector = page.getByRole("combobox", {
            name: "Filter by branch",
          });
          await page
            .getByText(
              /^1 classrooms? awaiting instructor approval for this branch/,
            )
            .waitFor();
          await checkLayout(page, "approvals", branchSelector);
          await branchSelector.selectOption(other);
          await page
            .getByText(
              /^0 classrooms awaiting instructor approval for this branch/,
            )
            .waitFor();
          await branchSelector.selectOption(branchId);
          await page
            .getByText(
              /^1 classrooms? awaiting instructor approval for this branch/,
            )
            .waitFor();
          const desk = page.locator(".lesson-desk").first();
          await desk.locator("summary").first().press("Enter");
          const branchOperations = desk.getByRole("combobox", {
            name: "Branch",
            exact: true,
          });
          await branchOperations.selectOption(other);
          await desk
            .getByText(/Awaiting instructor confirmation · None/)
            .waitFor();
          await branchOperations.selectOption(branchId);
          await desk
            .getByText(
              /Awaiting instructor confirmation · Pending branch workshop/,
            )
            .waitFor();
          const boardView = desk
            .locator("details")
            .filter({
              has: page
                .locator("summary")
                .filter({ hasText: "Center notices" }),
            })
            .last();
          await boardView.locator("summary").first().press("Enter");
          await checkLayout(
            page,
            "updates",
            boardView.getByRole("textbox", { name: "English update" }),
          );
          const text = "Bring the " + mode + " practice packet.";
          await boardView
            .getByRole("textbox", { name: "English update" })
            .fill(text);
          await boardView
            .getByRole("button", { name: "Preview update" })
            .press("Enter");
          await boardView
            .getByRole("region", { name: "Notice preview" })
            .getByText(text)
            .waitFor();
          assert.ok(
            !(await call(learners[0], board)).notices.some(
              (n) => n.body === text,
            ),
          );
          await boardView
            .getByRole("button", { name: "Approve and publish" })
            .press("Enter");
          await boardView.getByText("Published in this classroom.").waitFor();
          assert.equal(
            (await call(learners[0], board)).notices.filter(
              (n) => n.body === text,
            ).length,
            1,
          );
          assert.ok(
            !(await call(teacher, board)).notices.some((n) => n.body === text),
          );
          const publish = async (kind, audience, body, sessionId) => {
            await boardView
              .getByRole("combobox", { name: "Update", exact: true })
              .selectOption(kind);
            await boardView
              .getByRole("combobox", { name: "Audience", exact: true })
              .selectOption(audience);
            if (sessionId)
              await boardView
                .getByRole("combobox", { name: "Cancelled session" })
                .selectOption(sessionId);
            await boardView
              .getByRole("textbox", { name: "English update" })
              .fill(body);
            await boardView
              .getByRole("button", { name: "Preview update" })
              .press("Enter");
            await boardView
              .getByRole("region", { name: "Notice preview" })
              .getByText(body)
              .waitFor();
            await boardView
              .getByRole("button", { name: "Approve and publish" })
              .press("Enter");
            await boardView.getByText("Published in this classroom.").waitFor();
          };
          const cancelledText = "Cancelled " + mode + " lesson for learners.";
          await publish(
            "cancellation",
            "class",
            cancelledText,
            cancelled[mode === "dynamic" ? 0 : 1],
          );
          assert.equal(
            (await call(learners[0], board)).notices.filter(
              (n) => n.body === cancelledText,
            ).length,
            1,
          );
          const weekly = "Check the schedule before the next workshop.";
          await publish("bulletin", "staff", weekly);
          const staffNotices = (await call(teacher, board)).notices;
          assert.equal(staffNotices.filter((n) => n.body === weekly).length, 1);
          assert.ok(!staffNotices.some((n) => n.body === cancelledText));
          const instructor = await open(teacher, "dashboard");
          const lessons = instructor.locator(".lesson-desk").first();
          await lessons.locator("summary").first().press("Enter");
          await lessons
            .locator("summary")
            .filter({ hasText: "Center notices" })
            .press("Enter");
          await lessons.getByText(weekly, { exact: true }).waitFor();
          assert.equal(await lessons.getByText(cancelledText).count(), 0);
        },
      );
    }
    await correct(result[0], 0);
    await verify(0);
    console.log(
      "PASS",
      mode,
      "P61/P63 released corrections, duplicate and reversed grades, privacy, attendance, branch and CSV totals",
    );
  }
  await correct(result[0], 1);
  await lesson(learners[0], "retry", { assignment: assignmentId });
  await submit(learners[0]);
  await verify(0);
  const pending = gate(ids[center]);
  const exportAttempt = report(403);
  try {
    for (let i = 0; i < 500 && !pending.heldAt; i++) await delay(10);
    assert.ok(
      pending.heldAt,
      "Export paused at the consuming entitlement check",
    );
    await call(teacher, "/api/consent-links", {
      kind: "center",
      action: "revoke",
      requesterId: ids[center],
    });
  } finally {
    pending.release();
  }
  assert.doesNotMatch(
    JSON.stringify(await exportAttempt),
    /csv|Academic reporting workshop/,
  );
  assert.deepEqual((await call(learners[0], board)).notices, []);
  await call(center, board, bulletin, 403);
  await call(center, board, confirmed, 403);
  await report(403);
  assert.deepEqual((await call("admin", staffReview)).staff, []);
  assert.equal(await summary(), undefined);
  assert.deepEqual(await pendingNorth(), []);
  assert.deepEqual((await call(center, "/api/lessons")).pending, []);
}
