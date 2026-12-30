import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function testCombinedPhase({
  request,
  registerAccount,
  adminId,
  adminPassword,
  values,
  storagePrefix,
  centerFixtures,
  gate,
  emailMessages,
  waitForAccountMail,
  cookieJars,
  base,
}) {
  const center = "managed-center",
    teacher = "managed-teacher",
    centerId = centerFixtures.center.user.id;
  const second = (await request("/api/auth/me", { user: "invite-probe" })).user;
  assert.equal(second.role, "admin");
  const post = (user, path, body, status = 200, expectedAccountId) =>
    request(path, {
      user,
      method: "POST",
      body,
      status,
      expectedAccountId,
      ip: "192.0.2.151",
    });
  const password = "isolated-guardian-password";
  const signup = async (alias, role = "student", extra = {}) =>
    (
      await registerAccount(alias, {
        name: alias,
        email: alias + "@example.test",
        password,
        role,
        ...extra,
      })
    ).user;
  const a = await signup("guardian-alpha", "parent"),
    b = await signup("guardian-beta", "parent");
  const s = await signup("elder-sibling", "student", {
    studentOnboarding: {
      target: 1440,
      weekdayMinutes: [30, 30, 30, 30, 30, 0, 0],
      reportedBaseline: {
        date: "2025-11-20",
        source: "Bluebook practice",
        rw: 610,
        math: 640,
      },
    },
  });
  const other = await signup("younger-sibling");
  const alternate = "other-guardian-session";
  const login = (user, account, pw = password) =>
    post(user, "/api/auth/login", { email: account.email, password: pw });
  const consent = "/api/consent-links",
    view = async (user) =>
      (await request(consent + "?kind=parent", { user })).links;
  const change = (user, body, status = 200) =>
    post(user.name, consent, { kind: "parent", ...body }, status, user.id);
  const empty = {
    attendance: false,
    scores: false,
    assignments: false,
    calendar: false,
    activity: false,
  };
  const users = "/api/admin/users";
  const lookup = async (account) =>
    request(users + "?email=" + account.email, { user: "admin" });
  const lifecycle = async (account, action, overrides = {}, status = 200) =>
    post(
      "admin",
      users,
      {
        lifecycle: action,
        revision: (await lookup(account)).user.revision,
        targetAccountId: account.id,
        email: account.email,
        confirmEmail: account.email,
        confirmed: true,
        reason: "Verified fixture request",
        password: adminPassword,
        ...overrides,
      },
      status,
      adminId,
    );
  await lifecycle(a, "export", { password: "incorrect" }, 403);
  await lifecycle(a, "delete", { confirmed: false }, 400);
  const snapshot = await lifecycle(a, "export");
  assert.equal(snapshot.record.id, a.id);
  assert.doesNotMatch(
    JSON.stringify(snapshot),
    /credential|password|token|subject|workspace:|adminGrant/i,
  );
  const start = emailMessages.length;
  await lifecycle(a, "recovery");
  const mail = await waitForAccountMail(a.email, start);
  const token = new URLSearchParams(
    new URL(mail.text.match(/https?:\/\/\S+/)[0]).hash.slice(1),
  ).get("token");
  await post("guest", "/api/auth/reset-confirm", {
    token,
    password: password + "-new",
  });
  assert.equal((await lookup(a)).audit[0].outcome, "Password reset completed");
  assert.equal((await request("/api/auth/me", { user: a.name })).user, null);
  await login(a.name, a, password + "-new");
  assert.deepEqual(await view(a.name), []);
  await post(a.name, "/api/auth/logout", {}, 200, a.id);
  await login(a.name, b);
  await request(consent + "?kind=parent", {
    user: a.name,
    expectedAccountId: a.id,
    status: 409,
  });
  await post(a.name, "/api/auth/logout", {}, 200, b.id);
  await login(a.name, a, password + "-new");
  await login(alternate, a, password + "-new");
  assert.notEqual(cookieJars.get(a.name), cookieJars.get(alternate));
  assert.deepEqual(await view(alternate), []);
  console.log(
    "PASS: verified guardian recovery, confirmed account export, logout, account switching and independent sessions without inherited access.",
  );

  const reviewUrl = "/api/center/review?branches=1&target=" + centerId;
  const ids = [randomUUID(), randomUUID()];
  for (const [i, id] of ids.entries())
    await post(
      center,
      "/api/center/rooms",
      {
        action: "addBranch",
        id,
        name: "Review campus " + i,
        location: "Review address " + i,
      },
      200,
      centerId,
    );
  const review = async (
    user,
    id,
    action,
    expected,
    status = 200,
    branchId = ids[0],
  ) =>
    post(
      user,
      reviewUrl,
      {
        branchId,
        action,
        expected,
        confirmed: true,
        text: "Fixture evidence for decision " + action,
      },
      status,
      id,
    );
  const decision = async (...args) =>
    (await review(...args)).branches.find((x) => x.id === ids[0]).ownership;
  await review(center, centerId, "approve", "initial", 403);
  const first = await decision(center, centerId, "submit", "initial");
  const returned = await decision("admin", adminId, "correct", first.revision);
  const again = await decision(center, centerId, "submit", returned.revision);
  const rejected = await decision("admin", adminId, "reject", again.revision);
  const appeal = await decision(center, centerId, "appeal", rejected.revision);
  await review("admin", adminId, "approve", appeal.revision, 403);
  const branches = (
    await review("invite-probe", second.id, "approve", appeal.revision)
  ).branches;
  assert.equal(branches.find((r) => r.id === ids[1]).ownership, undefined);
  const roomsView = await request("/api/center/rooms", {
    user: center,
    expectedAccountId: centerId,
  });
  assert.doesNotMatch(
    JSON.stringify(roomsView),
    /ownership|Fixture evidence|archivedReviews/,
  );
  assert.deepEqual(
    branches
      .find((r) => r.id === ids[0])
      .ownership.history.map((e) => e.action),
    ["submit", "correct", "submit", "reject", "appeal", "approve"],
  );
  await request(reviewUrl, {
    user: "center",
    expectedAccountId: (await request("/api/auth/me", { user: "center" })).user
      .id,
    status: 403,
  });
  console.log(
    "PASS: two branch records, evidence, corrections, independent appeal, self-approval denial and preserved history.",
  );

  const proposal = "/api/center/instructor-proposals",
    room = randomUUID(),
    path = "/api/center/classrooms/" + room;
  await post(
    center,
    "/api/center/classrooms",
    {
      action: "propose",
      idempotencyKey: room,
      instructorId: centerFixtures.teacher.user.id,
      name: "Scope review classroom",
      description: "Scoped access",
    },
    201,
  );
  await post(teacher, proposal, {
    action: "approve",
    proposalId: room,
    scopes: ["attendance"],
  });
  const read = async () => (await request(path, { user: center })).classroom;
  const initial = await read();
  assert.equal(initial.code, "");
  const teacherView = async () =>
    (await request("/api/classrooms/" + room, { user: teacher })).room;
  await post(s.name, "/api/classrooms", {
    action: "join",
    code: (await teacherView()).code,
    centerConsent: { centerId, version: 1 },
  });
  assert.deepEqual((await read()).pendingMembers, []);
  const pending = (await teacherView()).pendingMembers[0];
  await post(teacher, "/api/classrooms/" + room + "/members", {
    action: "approve",
    studentId: s.id,
    joinedAt: pending.joinedAt,
  });
  const active = await read();
  assert.equal(active.members[0].id, s.id);
  for (const action of ["event", "capacity", "enrollment"])
    await post(
      center,
      path,
      { action, expectedRevision: active.revision },
      403,
    );
  await post(
    center,
    "/api/center/rooms",
    { action: "place", id: room, branchId: ids[0] },
    403,
    centerId,
  );
  const reports = async () =>
    JSON.stringify(
      (await request(consent + "?kind=center", { user: center })).links,
    );
  assert.ok(!(await reports()).includes(room));
  const mark = {
    action: "attendance",
    studentId: s.id,
    date: new Date().toISOString().slice(0, 10),
    status: "present",
    expectedRevision: active.revision,
  };
  const marked = (await post(center, path, mark)).classroom;
  const setScopes = async (scopes) => {
    const current = (await request(proposal, { user: teacher })).proposals.find(
      (p) => p.id === room,
    );
    return post(teacher, proposal, {
      action: "set-management",
      roomId: room,
      expectedRevision: current.management.revision,
      enabled: !!scopes,
      scopes,
    });
  };
  await setScopes(["reporting"]);
  assert.ok((await reports()).includes(room));
  assert.deepEqual((await read()).members, []);
  await post(center, path, { ...mark, expectedRevision: marked.revision }, 403);
  assert.equal((await teacherView()).attendance[0].status, "present");
  console.log(
    "PASS: attendance-only classroom, denied scheduling and enrollment, scoped reporting and blocked pending attendance edit.",
  );

  for (const guardian of [a, b]) {
    await change(guardian, { action: "request", email: s.email });
    await change(s, {
      action: "approve",
      permissions: { ...empty, attendance: true },
      requesterId: guardian.id,
    });
  }
  await change(a, { action: "request", email: other.email });
  await change(other, {
    action: "approve",
    permissions: { ...empty, calendar: true },
    requesterId: a.id,
  });
  const current = async (user) =>
    (await view(user)).find((item) => item.id === s.id);
  const originalB = await current(b.name);
  assert.equal(originalB.attendance[0].status, "present");
  const adjust = (expiresAt, status = 200) =>
    change(
      s,
      {
        action: "sharing",
        scope: "scores",
        enabled: true,
        expiresAt,
        requesterId: a.id,
      },
      status,
    );
  await adjust(Date.now() - 1, 400);
  await change(
    b,
    { action: "sharing", scope: "scores", enabled: true, requesterId: b.id },
    403,
  );
  const deadline = Date.now() + 1800;
  await adjust(deadline);
  const due = Date.now() + 500;
  await change(a, {
    action: "score-reminder",
    targetId: s.id,
    at: due,
    expected: (await current(a.name)).updatedAt,
  });
  await delay(Math.max(0, due - Date.now() + 5));
  const delivered = await current(a.name);
  assert.equal(delivered.reminderDue, true);
  assert.equal(delivered.progress.latestScore.score, 1250);
  const slowSibling = gate(a.id, other.id);
  const [crossed] = await Promise.all([
    current(a.name),
    delay(Math.max(0, deadline - Date.now() + 10)).then(() =>
      slowSibling.release(),
    ),
  ]);
  assert.ok(slowSibling.heldAt < deadline);
  assert.equal(crossed.attendance[0].status, "present");
  assert.equal(crossed.permissions.scores, false);
  assert.equal(crossed.reminderDue, false);
  assert.deepEqual(crossed.progress, {});
  console.log(
    "PASS: an authorized score reminder was delivered and a sibling lookup across expiry retained attendance alone.",
  );

  for (const mode of availableWorkspaceModes.toReversed()) {
    const selected = await request("/api/account/workspace-experience", {
      user: s.name,
      method: "PUT",
      expectedAccountId: s.id,
      body: {
        workspaceExperience: mode,
        expectedWorkspaceExperience: dynamicWorkspaceEnabled && mode === "ai" ? "dynamic" : "ai",
      },
    });
    assert.equal(selected.workspaceExperience, mode);
    const parentMode="/api/account/role-experience?role=parent";
    const parentContext={user:a.name,expectedAccountId:a.id};
    const saved=await request(parentMode,parentContext);
    await request(parentMode,{...parentContext,method:"PUT",body:{expectedWorkspaceExperience:saved.workspaceExperience,workspaceExperience:mode}});
    assert.equal((await request("/api/auth/me",{user:alternate})).user.roleExperience,mode);
    const until = Date.now() + 3000;
    await adjust(until);
    const live = await current(a.name);
    assert.equal(live.progress.latestScore.score, 1250);
    await change(a, {
      action: "score-reminder",
      targetId: s.id,
      expected: live.updatedAt,
      at: until + 1,
    });
    const original = await current(alternate);
    assert.equal(original.scoreReminder, until + 1);
    assert.equal(original.reminderDue, false);
    const holds = gate(a.id);
    const draft = post(
      a.name,
      "/api/assistant",
      {
        kind: "family",
        subject: s.id,
        confirmed: true,
        requestId: randomUUID(),
      },
      403,
      a.id,
    );
    const report = post(
      alternate,
      "/api/account/report",
      { studentId: s.id },
      403,
      a.id,
    );
    const [failedDraft, failedExport] = await Promise.all([
      draft,
      report,
      delay(Math.max(0, until - Date.now() + 10)).then(() => holds.release()),
    ]);
    assert.ok(
      holds.modelAt < until && holds.heldAt < until,
      "Both requests must be in flight at expiry.",
    );
    assert.equal(holds.facts.latestScore, 1250);
    assert.doesNotMatch(
      JSON.stringify([failedDraft, failedExport]),
      /1250|csv|draft|Review the supplied facts/,
    );
    assert.equal(
      (await change(a, { action: "recheck", links: [original] })).current,
      false,
    );
    const [after, bView, secondSession] = await Promise.all([
      current(a.name),
      current(b.name),
      current(alternate),
    ]);
    assert.deepEqual(bView, originalB);
    assert.deepEqual(secondSession, after);
    assert.equal(after.permissions.scores, false);
    assert.equal(after.attendance[0].status, "present");
    assert.equal(after.scoreReminder, undefined);
    assert.equal(after.reminderDue, false);
    assert.deepEqual(after.progress, {});
    assert.ok(
      after.history.some(
        (e) => e.scope === "scores" && e.action === "expired" && e.at === until,
      ),
    );
    assert.ok(!JSON.stringify(after).includes("1250"));
    assert.equal((await view(b.name)).length, 1);
    assert.deepEqual(
      (await view(a.name)).find((c) => c.id === other.id).permissions,
      { ...empty, calendar: true },
    );
    await post(
      b.name,
      "/api/account/report",
      { studentId: other.id },
      403,
      b.id,
    );
    console.log(
      "PASS: " +
        mode +
        " score expiry during export, scheduled reminder and pending AI generation, two sessions, both guardians, sibling isolation and audit.",
    );
  }
  if (
    process.env.SAT_BROWSER_TESTS === "1" ||
    process.env.SAT_FAMILY_BROWSER_TESTS === "1"
  ) {
    const { chromium } = await import("playwright");
    const browser = await chromium.launch();
    try {
      const open = async (user, width, path) => {
        const context = await browser.newContext({
          locale: "ar-EG",
          viewport: { width, height: 850 },
          reducedMotion: "reduce",
        });
        await context.route("**/*", (route) =>
          new URL(route.request().url()).origin === base
            ? route.continue()
            : route.abort(),
        );
        await context.addCookies([
          {
            name: "sat_session_next",
            value: cookieJars.get(user).split("=")[1],
            url: base,
          },
        ]);
        const page = await context.newPage();
        page.setDefaultTimeout(12000);
        await page.goto(base + "/?view=" + path);
        return page;
      };
      const [parent, peer, student] = await Promise.all([
        open(a.name, 390, "parent-progress"),
        open(b.name, 1280, "parent-progress"),
        open(s.name, 390, "student-parent-access"),
      ]);
      const attendance = (page) =>
        page.getByRole("heading", { name: "Attendance", exact: true });
      await attendance(parent).waitFor();
      await attendance(peer).waitFor();
      await student
        .getByText("Guardian preview", { exact: false })
        .first()
        .waitFor();
      for (const page of [parent, peer, student])
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 2,
          ),
          "Family tools must fit the viewport",
        );
      const until = Date.now() + 5500;
      await adjust(until);
      const score = parent.getByText("1250", { exact: true });
      await score.waitFor();
      await parent.getByText(/AI draft for review/).click();
      await parent
        .getByRole("button", { name: "Confirm and generate" })
        .click();
      const draft = parent.getByLabel("Editable draft");
      await draft.waitFor();
      assert.ok(Date.now() < until);
      await delay(Math.max(0, until - Date.now() + 50));
      await draft.waitFor({ state: "detached", timeout: 1500 });
      await score.waitFor({ state: "detached", timeout: 1500 });
      await attendance(parent).waitFor();
      await attendance(peer).waitFor();
      await parent.reload();
      await attendance(parent).waitFor();
      assert.equal(await score.count(), 0);
      assert.equal(
        await peer.getByText("younger-sibling", { exact: false }).count(),
        0,
      );
      console.log(
        "PASS: mobile grant preview and live score and AI draft removal, attendance retained on both screens, reload and sibling isolation.",
      );
      const admin = await open("admin", 390, "admin-users");
      await admin.getByLabel("Registered email").fill(other.email);
      await admin.getByRole("button", { name: "Find user" }).click();
      await admin.getByLabel("Account role").selectOption("instructor");
      await admin.getByRole("button", { name: "Review role change" }).click();
      const approve = admin.getByRole("button", {
        name: "Confirm role change",
      });
      await approve.waitFor();
      assert.ok(await approve.isDisabled());
      await admin
        .getByLabel("Reason for change")
        .fill("Temporary teaching coverage");
      assert.ok(await approve.isEnabled());
      await admin.getByRole("button", { name: "Cancel review" }).click();
      await admin
        .getByRole("button", { name: "Delete account", exact: true })
        .click();
      await admin.getByText(/Permanently remove the login/).waitFor();
      await admin.getByLabel("Confirm account email").waitFor();
      await admin.getByLabel("Your administrator password").waitFor();
      assert.ok(
        await admin.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
        "Account review must fit on mobile.",
      );
      assert.equal((await lookup(other)).user.role, "student");
      console.log(
        "PASS: mobile administrator role preview, reason validation, cancellation and deletion impact confirmation.",
      );
    } finally {
      await browser.close();
    }
  }
  await change(b, { action: "request", email: other.email });
  await change(other, { action: "decline", requesterId: b.id });
  await change(other, { action: "revoke", requesterId: a.id });
  for (const [guardian, status] of [
    [b, "declined"],
    [a, "revoked"],
  ]) {
    const isolated = (await view(guardian.name)).find((c) => c.id === other.id);
    assert.equal(isolated.status, status);
    assert.equal(isolated.progress, undefined);
    assert.equal(isolated.attendance, undefined);
  }
  assert.deepEqual(await current(b.name), originalB);
  console.log(
    "PASS: declining and revoking sibling access left the other learner’s grants untouched.",
  );
  const issue = randomUUID();
  await post(
    a.name,
    "/api/cases",
    {
      id: issue,
      action: "open",
      kind: "correction",
      summary: "Check a disputed attendance mark.",
    },
    200,
    a.id,
  );
  assert.ok(
    (
      await request("/api/cases", { user: "admin", expectedAccountId: adminId })
    ).cases.some((c) => c.id === issue),
  );
  assert.ok(
    !(
      await request("/api/cases", { user: b.name, expectedAccountId: b.id })
    ).cases.some((c) => c.id === issue),
  );
  await change(a, { action: "withdraw", targetId: s.id });
  assert.equal((await current(alternate)).status, "withdrawn");
  assert.deepEqual(await current(b.name), originalB);
  console.log(
    "PASS: guardian correction reached staff privately and withdrawal left other guardian access intact.",
  );

  const rooms = "/api/admin/classrooms";
  const directory = async () =>
    (await request(rooms, { user: "admin" })).classrooms.find(
      (c) => c.id === room,
    );
  const key = storagePrefix + "academy-room:" + room;
  const stored = JSON.parse(values.get(key));
  stored.pendingMembers = [stored.members[0]];
  values.set(key, JSON.stringify(stored));
  const before = await directory();
  assert.ok(!JSON.stringify(before).includes(s.id));
  const resolve = (actor, expected, action, status = 200) =>
    post(
      actor,
      rooms,
      {
        action,
        id: room,
        expected,
        reason: "Fixture dispute resolved",
        confirmed: true,
        reference: action === "revoke" ? "" : before.relationships[0].reference,
      },
      status,
      adminId,
    );
  await resolve("guardian-beta", before.revision, "deduplicate", 403);
  await resolve("admin", before.revision, "deduplicate");
  await resolve("admin", before.revision, "remove", 409);
  const merged = await directory();
  assert.equal(merged.pendingEnrollments, 0);
  assert.equal(merged.approvedStudents, 1);
  await resolve("admin", merged.revision, "revoke");
  await request(path, { user: center, status: 403 });
  const decisions=(await request("/api/admin/activity",{user:"admin"})).history.filter(e=>e.reason==="Fixture dispute resolved");
  assert.equal(decisions.length,2);
  assert.deepEqual(decisions.map(e=>e.outcome).sort(),["Modified","Revoked"]);
  assert.ok(decisions.every(e=>e.actor===adminId.slice(0,12)&&e.record.includes(room.slice(0,12))&&e.at&&e.action));
  await resolve("admin", (await directory()).revision, "remove");
  const final = await directory();
  assert.deepEqual(
    final.resolutions.map((r) => r.action),
    ["deduplicate", "revoke", "remove"],
  );
  assert.equal((await teacherView()).attendance[0].status, "present");
  assert.deepEqual((await current(b.name)).permissions, originalB.permissions);
  console.log(
    "PASS: private relationship references, duplicate consolidation, disputed management and enrollment, preserved guardian permissions and audit.",
  );

  await post(other.name, users, { email: other.email, role: "admin" }, 403);
  assert.ok(
    (await request("/api/admin/activity", { user: "admin" })).events.some(
      (e) =>
        e.changedFields.includes("denied-promotion") &&
        e.actorRef === other.id.slice(0, 8),
    ),
  );
  assert.equal((await lookup(other)).user.role, "student");
  const roleChange = async (role, expiresAt = Date.now() + 60000) =>
    post(
      "admin",
      users,
      {
        role,
        email: other.email,
        targetAccountId: other.id,
        revision: (await lookup(other)).user.revision,
        reason: "Temporary course coverage",
        ...(role === "instructor" ? { staffExpiresAt: expiresAt } : {}),
      },
      200,
      adminId,
    );
  assert.equal(
    (await roleChange("instructor")).audit[0].reason,
    "Temporary course coverage",
  );
  await roleChange("student");
  const historyForOther=async()=>(await request("/api/admin/activity",{user:"admin"})).history.filter(e=>e.record==="Account "+other.id.slice(0,12));
  assert.equal((await historyForOther()).filter(e=>e.reason==="Temporary course coverage").length,2);
  await post(
    other.name,
    "/api/classrooms",
    { action: "create", name: "After revocation" },
    403,
  );
  for (const mode of availableWorkspaceModes.toReversed()) {
    await request("/api/account/workspace-experience", {
      user: other.name,
      method: "PUT",
      expectedAccountId: other.id,
      body: {
        workspaceExperience: mode,
        expectedWorkspaceExperience: dynamicWorkspaceEnabled && mode === "ai" ? "dynamic" : "ai",
      },
    });
    const until = Date.now() + 5000; // Allow both HTTP calls to finish before expiry on a busy worker.
    await roleChange("instructor", until);
    assert.equal(
      (await request("/api/auth/me", { user: other.name })).user.role,
      "instructor",
    );
    await delay(Math.max(0, until - Date.now()));
    await post(
      other.name,
      "/api/classrooms",
      { action: "create", name: "Expired class" },
      403,
    );
    const current = (await request("/api/auth/me", { user: other.name })).user;
    assert.equal(current.role, "student");
    assert.equal(current.workspaceExperience, mode);
  }
  console.log(
    "PASS: temporary instructor authority expires in each available workspace.",
  );
  assert.equal((await historyForOther()).filter(e=>e.outcome==="Expired").length,availableWorkspaceModes.length);
  const deletion = await lifecycle(other, "delete");
  assert.equal(deletion.outcome, "Identity deleted");
  assert.equal(
    (await request("/api/auth/me", { user: other.name })).user,
    null,
  );
  await post(
    other.name,
    "/api/auth/login",
    { email: other.email, password },
    401,
  );
  const removed = JSON.parse(values.get(storagePrefix + "user:" + other.id));
  assert.equal(removed.adminAudit[0].id, deletion.receipt);
  assert.equal(removed.passwordHash, "");
  assert.equal(removed.email, "");
  console.log(
    "PASS: denied self-promotion recorded, temporary role, revocation, deletion receipt and invalidated login.",
  );
}
