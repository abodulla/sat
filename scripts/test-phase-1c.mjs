import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export async function testPermissions({
  request,
  registerAccount,
  room,
  centerFixtures,
  gate,
  base,
  cookieJars,
}) {
  const identity = async (user) =>
    (await request("/api/auth/me", { user })).user;
  const center = "managed-center",
    owner = "managed-teacher",
    teacher = "teacher",
    delegate = "teacher2";
  const { roomId } = centerFixtures;
  const ids = new Map();
  const call = async (user, path, body, status = 200) => {
    if (!ids.has(user)) ids.set(user, (await identity(user)).id);
    return request(path, {
      user,
      method: body ? "POST" : "GET",
      body,
      status,
      expectedAccountId: ids.get(user),
    });
  };
  const panel = (user, body, status) =>
    call(user, "/api/permissions", body, status);
  const history = async () =>
    (await request("/api/admin/activity", { user: "admin" })).history;
  const preview = "/api/admin/preview";
  for (const user of [teacher, "parent", "student", center])
    await call(user, preview, undefined, 403);
  const doc = (await call("admin", preview)).document;
  assert.match(doc, /Temporary · Grading/);
  assert.doesNotMatch(
    doc,
    /example.test|Managed Fixture|<script|<form|href=|src=|passwordHash|sat_session/i,
  );
  await call("student", "/api/permissions", undefined, 403);
  await request("/api/permissions", { user: teacher, status: 409 });
  await request("/api/admin/activity", { user: teacher, status: 403 });
  const response = await fetch(base + "/api/admin/activity", {
    method: "POST",
    headers: { origin: base, cookie: cookieJars.get("admin") },
  });
  assert.equal(response.status, 405);
  const teacherRoom = async () =>
    (await request("/api/classrooms/" + room.id, { user: teacher })).room;
  const direct = async (scopes, dates = {}) => {
    const details = (await panel(teacher)).rooms.find((r) => r.id === room.id);
    await panel(teacher, {
      action: "invite",
      email: "teacher2@example.test",
      scopes,
      roomId: room.id,
      expectedRevision: details.revision,
      ...dates,
    });
    const pending = (await panel(delegate)).incoming.find(
      (g) => g.roomId === room.id,
    );
    assert.ok(!pending.work);
    return { roomId: room.id, grantId: pending.id };
  };
  const until = (ms) => delay(Math.max(0, ms - Date.now() + 15));
  let binding = await direct(["co-teacher"]);
  await panel(delegate, { ...binding, action: "decline" });
  assert.equal((await panel(delegate)).incoming.length, 0);
  const startsAt = Date.now() + 8000;
  const expiresAt = startsAt + 8000;
  binding = await direct(["co-teacher", "grading"], { startsAt, expiresAt });
  const pending = await panel(delegate, { ...binding, action: "accept" });
  assert.ok(!pending.incoming[0].work);
  await panel(
    delegate,
    { ...binding, action: "post", title: "Premature", body: "Still closed" },
    403,
  );
  await until(startsAt);
  const work = (await panel(delegate)).incoming[0].work;
  assert.ok(work.posts && work.submissions.length);
  // Randomized SAT answers may contain words like “membership”. Check
  // every disclosed answer against the owner's submission, including its
  // exact field set, then screen the remaining metadata for private data.
  const before = await teacherRoom();
  const metadata = structuredClone(work);
  for (const item of metadata.submissions) {
    const source = before.submissions.find(s => s.id === item.id);
    assert.ok(source);
    assert.deepEqual(item.answers, source.review.map(r => ({
      prompt: r.prompt,
      answer: r.numericResponse ?? r.options[r.selected] ?? "Unanswered",
    })));
    assert.ok(!JSON.stringify(work).includes(source.studentId));
    if (source.teacherFeedback)
      assert.ok(!JSON.stringify(work).includes(source.teacherFeedback));
    delete item.answers;
  }
  assert.doesNotMatch(
    JSON.stringify(metadata),
    /teacherFeedback|explanation|studentId|password|email|members|code":/,
  );
  await request("/api/classrooms/" + room.id, { user: delegate, status: 403 });
  await panel(
    delegate,
    { ...binding, action: "mark", expectedRevision: work.revision },
    403,
  );
  const grade = work.submissions[0];
  const save = {
    ...binding,
    action: "grade",
    submissionId: grade.id,
    expectedRubricRevision: grade.teacherRubric?.revision ?? null,
    expectedRevision: work.revision,
    scores: { reasoning: 3, accuracy: 3, clarity: 4, completion: 3 },
    comment: "Check units.",
  };
  assert.ok(Date.now() < expiresAt);
  // Pause an already authenticated write inside the instructor revalidation.
  const queued = gate(null, null, "user:" + ids.get(delegate));
  const queuedSave = panel(delegate, save, 403);
  await until(expiresAt);
  queued.release();
  await queuedSave;
  assert.ok(
    queued.heldAt < expiresAt,
    "The job must be in flight before expiry.",
  );
  await panel(delegate, save, 403);
  assert.deepEqual((await teacherRoom()).submissions, before.submissions);
  assert.equal((await panel(delegate)).incoming.length, 0);
  const expired = (await panel(teacher)).issued.find(
    (g) => g.id === binding.grantId,
  );
  assert.ok(!expired);
  await panel(
    teacher,
    {
      ...binding,
      action: "review",
      decision: "retain",
      reason: "Responsibilities confirmed",
      expectedReview: null,
    },
    403,
  );
  console.log(
    "PASS: scoped teaching, pre-activation denial, queued grading at expiry and stale saves preserve existing submissions.",
  );

  await request("/api/auth/login", {
    user: "review-session",
    method: "POST",
    body: { email: "teacher@example.test", password: "teacher-test-password" },
  });
  assert.notEqual(cookieJars.get("review-session"), cookieJars.get(teacher));
  // Allow the initial read and invitation to complete on busy local workers.
  // The real deadline and the checks on both sides of it stay in effect.
  const reviewAt = Date.now() + 8000;
  binding = await direct(["attendance", "grading", "co-teacher"], {
    reviewAt,
    expiresAt: Date.now() + 30 * 86400000,
  });
  const granted = (await panel(delegate, { ...binding, action: "accept" }))
    .incoming[0];
  const graded = await panel(delegate, {
    ...save,
    ...binding,
    expectedRevision: granted.work.revision,
  });
  assert.equal(graded.incoming[0].work.submissions[0].teacherRubric.total, 13);
  const marked = await panel(delegate, {
    ...binding,
    action: "mark",
    studentId: granted.work.members[0].id,
    date: new Date().toISOString().slice(0, 10),
    status: "late",
    expectedRevision: graded.incoming[0].work.revision,
  });
  assert.ok(marked.incoming[0].work.marks.some((m) => m.status === "late"));
  const posted = await panel(delegate, {
    ...binding,
    action: "post",
    title: "Class reminder",
    body: "Check the next assignment.",
    expectedRevision: marked.incoming[0].work.revision,
  });
  assert.ok(
    posted.incoming[0].work.posts.some((p) => p.title === "Class reminder"),
  );
  await until(reviewAt);
  const reloads = await Promise.all([
    panel(teacher),
    panel("review-session"),
    panel(teacher),
  ]);
  for (const r of reloads)
    assert.equal(r.issued.filter((g) => g.remindedAt === reviewAt).length, 1);
  const matches = async () =>
    (await history()).filter((e) =>
      e.record.includes(binding.grantId.slice(0, 12)),
    );
  assert.equal((await matches()).filter((e) => e.outcome === "Due").length, 1);
  const review = {
    ...binding,
    action: "review",
    expectedReview: reviewAt,
    decision: "modify",
    scopes: ["attendance"],
    reason: "Change in duties",
    reviewAt: Date.now() + 10 * 86400000,
  };
  await panel(delegate, review, 403);
  const changed = await panel(teacher, review);
  await panel(teacher, review, 409);
  const reduced = (await panel(delegate)).incoming[0];
  assert.ok(!reduced.work.posts && !reduced.work.submissions);
  await panel(delegate, { ...save, ...binding }, 403);
  await panel(teacher, {
    ...review,
    decision: "retain",
    reviewVersion: changed.issued.find((g) => g.id === binding.grantId)
      .reviewVersion,
    expectedReview: review.reviewAt,
    reviewAt: Date.now() + 20 * 86400000,
    reason: "Responsibilities confirmed",
  }).then(async (result) => {
    await panel(teacher, {
      ...review,
      decision: "revoke",
      reviewVersion: result.issued.find((g) => g.id === binding.grantId)
        .reviewVersion,
      expectedReview: result.issued.find((r) => r.id === binding.grantId)
        .reviewAt,
      reason: "Assignment ended",
    });
  });
  assert.ok(
    (await matches()).some(
      (e) => e.outcome === "Modified" && e.reason === "Change in duties",
    ),
  );
  assert.equal((await matches()).filter((e) => e.outcome === "Due").length, 1);
  assert.equal((await panel(delegate)).incoming.length, 0);
  console.log(
    "PASS: delegated rubric, attendance, announcement, one persisted review across concurrent reloads, retain, reduce and revoke.",
  );

  const roomUrl = "/api/center/classrooms/" + roomId;
  const latest = async () => (await call(center, roomUrl)).classroom;
  const staff = (name, body, status) =>
    call(name, "/api/center/staff", body, status);
  const move = (branchId) =>
    call(center, "/api/center/rooms", {
      action: "place",
      id: roomId,
      branchId,
    });
  const sites = [randomUUID(), randomUUID()];
  for (const [i, id] of sites.entries())
    await call(center, "/api/center/rooms", {
      action: "addBranch",
      id,
      name: "Coverage " + i,
      location: "Studio " + i,
    });
  await move(sites[0]);
  const users = ["coverage-one", "coverage-two"];
  const password = "coverage-fixture-password";
  const connect = (user, data) =>
    call(user, "/api/consent-links", { kind: "center", ...data });
  for (const user of users) {
    const email = user + "@example.test";
    await registerAccount(user, {
      name: "Coverage " + user,
      email,
      password,
      role: "student",
      preferredExam: "sat",
    });
    await request("/api/admin/users", {
      method: "POST",
      user: "admin",
      body: { email, role: "instructor" },
    });
    await connect(center, { action: "request", email });
    await connect(user, { action: "approve", requesterId: ids.get(center) });
    assert.deepEqual((await staff(user)).duties, []);
  }
  const [one, two] = users;
  const session = "coverage-session";
  await request("/api/auth/login", {
    method: "POST",
    user: session,
    body: { email: one + "@example.test", password },
  });
  assert.notEqual(cookieJars.get(one), cookieJars.get(session));
  const assign = async (user, scopes, options = {}, status = 200) =>
    call(
      center,
      roomUrl,
      {
        action: "staff",
        staffId: ids.get(user),
        scopes,
        branchId: sites[0],
        expectedRevision: (await latest()).revision,
        ...options,
      },
      status,
    );
  await assign(one, ["attendance"], { branchId: sites[1] }, 409);
  await assign(one, ["reporting"], {}, 400);
  const activate = async (user) => {
    const d = (await staff(user)).duties[0];
    assert.equal(d.branch, "Coverage 0");
    assert.ok(!d.classroom);
    return (
      await staff(user, { action: "accept-duty", roomId, grantId: d.grantId })
    ).duties[0];
  };
  const end = Date.now() + 60000;
  const start = Date.now() + 8000;
  await assign(one, ["schedule"], { startsAt: start, expiresAt: end });
  const first = await activate(one);
  assert.ok(first.accepted && !first.classroom);
  const queuedEvent = {
    action: "event",
    roomId,
    grantId: first.grantId,
    eventAction: "create",
    title: "Coverage event",
    description: "",
    kind: "lesson",
    startsAt: new Date(end + 5000).toISOString(),
  };
  await staff(session, queuedEvent, 403);
  await until(start);
  assert.ok((await staff(one)).duties[0].classroom.events.length);
  await assign(two, ["attendance"], { expiresAt: end });
  const second = await activate(two);
  assert.ok(second.classroom.members.length && !second.classroom.events.length);
  await call(two, "/api/account/report", {}, 403);
  await staff(two, { ...queuedEvent, grantId: second.grantId }, 403);
  await staff(one, { ...queuedEvent, roomId: room.id }, 403);
  const open = (await staff(session)).duties[0].classroom;
  await assign(one, []);
  await staff(
    session,
    { ...queuedEvent, expectedRevision: open.revision },
    403,
  );
  for (const user of [one, session])
    assert.deepEqual((await staff(user)).duties, []);
  assert.equal((await staff(two)).duties[0].grantId, second.grantId);
  await assign(two, ["schedule"], { expiresAt: end });
  const modified = (await staff(two)).duties[0];
  assert.ok(!modified.classroom && modified.grantId !== second.grantId);
  await staff(two, {
    action: "decline-duty",
    roomId,
    grantId: modified.grantId,
  });
  assert.deepEqual((await staff(two)).duties, []);
  const staffDeadline = Date.now() + 8000;
  await assign(one, ["schedule"], { expiresAt: staffDeadline });
  const activeDuty = await activate(one);
  const originalEvents = activeDuty.classroom.events;
  const hold = gate(null, null, "center-rooms:v1:" + ids.get(center));
  const delayed = staff(
    session,
    {
      ...queuedEvent,
      grantId: activeDuty.grantId,
      expectedRevision: activeDuty.classroom.revision,
    },
    403,
  );
  await until(staffDeadline);
  hold.release();
  await delayed;
  assert.ok(hold.heldAt < staffDeadline);
  assert.deepEqual((await latest()).events, originalEvents);
  assert.deepEqual((await staff(one)).duties, []);
  await assign(two, ["attendance"], { expiresAt: end });
  await activate(two);
  await move(sites[1]);
  assert.deepEqual((await staff(two)).duties, []);
  await move(sites[0]);
  assert.deepEqual((await staff(two)).duties, []);
  await move(null);
  for (const id of sites)
    await call(center, "/api/center/rooms", { id, action: "removeBranch" });
  for (const user of users)
    await connect(user, { action: "revoke", requesterId: ids.get(center) });
  console.log(
    "PASS: two temporary staff, separate sessions, branch moves, schedule and export denials, independent revocation and preserved owner access.",
  );

  const management = async (enabled, expiresAt) => {
    const path = "/api/center/instructor-proposals";
    const p = (await call(owner, path)).proposals.find((p) => p.id === roomId);
    return call(owner, path, {
      action: "set-management",
      enabled,
      roomId,
      expiresAt,
      renewExpired: p.management.expired,
      expectedRevision: p.management.revision,
    });
  };
  const exporting = gate(ids.get(center));
  const download = call(center, "/api/account/report", {}, 403);
  for (let n = 0; n < 200 && !exporting.heldAt; n++) await delay(10);
  try {
    assert.ok(exporting.heldAt);
    await management(false);
  } finally {
    exporting.release();
  }
  assert.equal((await download).csv, undefined);
  const expiry = Date.now() + 8000;
  await management(true, expiry);
  const original = await latest();
  const managementPath = "/api/center/instructor-proposals";
  const current = (await call(owner, managementPath)).proposals.find(
    (p) => p.id === roomId,
  );
  await until(expiry);
  await call(
    owner,
    managementPath,
    {
      action: "set-management",
      roomId,
      enabled: true,
      expectedRevision: current.management.revision,
    },
    409,
  );
  await call(
    center,
    roomUrl,
    { action: "capacity", capacity: 20, expectedRevision: original.revision },
    403,
  );
  await call(center, "/api/account/report", {}, 403);
  await management(true);
  assert.equal((await latest()).capacity, original.capacity);
  const events = await history();
  for (const result of [
    "Approved",
    "Denied",
    "Modified",
    "Expired",
    "Withdrawn",
    "Revoked",
    "Retained",
  ])
    assert.ok(
      events.some(
        (e) => e.outcome === result && e.at && e.reason && e.actor && e.record,
      ),
      result,
    );
  assert.doesNotMatch(
    JSON.stringify(events),
    /password|@example|session_next|Private instructor|Check units|token|email:/i,
  );
  console.log(
    "PASS: center revocation mid-export, management expiry, audit outcomes, privacy and administrator-only preview.",
  );
  if (process.env.SAT_BROWSER_TESTS === "1")
    await browserChecks({ base, cookieJars });
}

export async function selectPreviewRole(frame, role) {
  // Use the visible label target in the sandboxed frame, then verify both
  // the native selection and the associated workspace panel.
  const radio = frame.getByLabel(role, { exact: true });
  // The modal's sandboxed frame can expose its DOM before Chromium
  // finishes focusing it. Focus the native control before testing its label.
  await radio.focus();
  assert.ok(await radio.evaluate(control => document.activeElement === control), role + " preview must receive focus");
  await frame.locator("label").filter({ hasText: role }).click();
  assert.ok(await radio.isChecked(), role + " preview must be selected");
  await frame.getByRole("heading", { name: role, exact: true }).waitFor();
}

async function browserChecks({ base, cookieJars }) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  async function open(user, view, width = 1280) {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width, height: 860 },
      locale: "ar-EG",
      timezoneId: "UTC",
    });
    const cookie = cookieJars.get(user);
    await context.addCookies([
      {
        name: "sat_session_next",
        value: cookie.slice(cookie.indexOf("=") + 1),
        url: base,
      },
    ]);
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.goto("/?view=" + view);
    return page;
  }
  const fits = async (page) =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
    );
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  try {
    const page = await open("admin", "admin-roles");
    await button(page, "Preview roles").click();
    const dialog = page.getByRole("dialog", { name: "Fictional role preview" });
    const frame = page.frameLocator('iframe[title="Fictional workspaces"]');
    await frame
      .getByRole("heading", { name: "Student", exact: true })
      .waitFor();
    assert.equal(await dialog.locator("iframe").getAttribute("sandbox"), "");
    const sideEffects = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" || r.url().includes("/api/classrooms"))
        sideEffects.push(r.url());
    });
    for (const role of [
      "Instructor",
      "Parent",
      "Learning center",
      "Administrator",
      "Temporary · Attendance",
      "Temporary · Grading",
    ]) {
      await selectPreviewRole(frame, role);
    }
    await frame
      .locator("section:visible")
      .getByText("Expired or revoked")
      .click();
    await frame
      .locator("section:visible")
      .getByText("Records hidden. Pending actions blocked.")
      .waitFor();
    assert.equal(await frame.locator("form,button,a,script").count(), 0);
    assert.doesNotMatch(
      await frame.locator("body").innerText(),
      /Test Teacher|Managed Fixture|@example/,
    );
    await page.setViewportSize({ width: 320, height: 760 });
    await fits(page);
    assert.ok(
      await frame
        .locator("body")
        .evaluate((b) => b.scrollWidth <= b.clientWidth + 2),
    );
    assert.deepEqual(sideEffects, []);
    if (process.env.SAT_TEST_ARTIFACT_DIR)
      await page.screenshot({
        path:
          process.env.SAT_TEST_ARTIFACT_DIR + "/phase-1c-preview-mobile.png",
      });
    await button(page, "Exit preview").click();
    await dialog.waitFor({ state: "hidden" });
    await button(page, "Preview roles").waitFor();
    const restored = await page.evaluate(
      async () => (await (await fetch("/api/auth/me")).json()).user.role,
    );
    assert.equal(restored, "admin");
    await page.goto("/?view=admin-activity");
    const audit = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Security and audit history" }),
      })
      .last();
    await audit.getByLabel("Reason", { exact: true }).fill("Change in duties");
    await audit
      .getByRole("combobox", { name: "Result" })
      .selectOption("Modified");
    await audit.locator("article").first().waitFor();
    assert.match(
      await audit.locator("article").first().innerText(),
      /Change in duties/,
    );
    await audit.getByLabel("Actor reference").fill("no-such-actor");
    assert.equal(await audit.locator("article").count(), 0);
    await button(page, "Clear filters").click();
    await fits(page);
    await page.close();

    const teacher = await open("teacher", "instructor-centers", 360);
    const panel = teacher.getByRole("region", {
      name: "Classroom permissions",
    });
    await panel.getByText("Invite an instructor", { exact: true }).click();
    await panel.getByLabel("Instructor email").fill("teacher2@example.test");
    await panel.getByRole("checkbox", { name: /co-teacher/ }).check();
    await fits(teacher);
    if (process.env.SAT_TEST_ARTIFACT_DIR)
      await panel.screenshot({
        path: process.env.SAT_TEST_ARTIFACT_DIR + "/phase-1c-invitation.png",
      });
    await button(panel, "Preview invitation").click();
    await panel.getByText("Change saved.").waitFor();
    const peer = await open("teacher2", "instructor-centers");
    const duties = peer.getByRole("region", { name: "Classroom permissions" });
    await duties.locator("summary").filter({ hasText: "co-teacher" }).click();
    await button(duties, "Accept teaching duties").click();
    await duties.getByLabel("Announcement title").waitFor();
    assert.equal(await duties.getByLabel("Enrolled learner").count(), 0);
    await button(panel, "Reload permissions").click();
    await panel
      .locator("summary")
      .filter({ hasText: "Teaching · Active" })
      .click();
    await panel
      .getByRole("combobox", { name: "Review reason" })
      .selectOption("Assignment ended");
    await button(panel, "Record decision").click();
    await panel
      .locator("summary")
      .filter({ hasText: "Teaching · Active" })
      .waitFor({ state: "detached" });

    await duties
      .getByLabel("Announcement title")
      .waitFor({ state: "detached" });
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Chromium preview sandbox, navigation, admin restoration, filtered audit, mobile invitation, acceptance and cross-browser revocation.",
    );
  } finally {
    await browser.close();
  }
}
