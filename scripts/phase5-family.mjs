import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import { checkLayout } from "./phase5-layout.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { approveFixtureCenter } from "./test-center-review.mjs";

export async function verifyFamily({
  request,
  registerAccount,
  base,
  cookieJars,
  gate,
  storagePrefix,
  values,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const admin = (await request("/api/auth/me", { user: "admin" })).user;
  const fixtures = { admin };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, {
      user,
      method,
      body,
      status,
      expectedAccountId: fixtures[user].id,
    });
  const create = async (name, role = "student", extra = {}) => {
    const { user } = await registerAccount(name, {
      name,
      email: name + "@example.test",
      password: "test-family-password",
      role: role === "instructor" ? "student" : role,
      ...extra,
    });
    fixtures[name] = user;
    if (role === "instructor")
      await call("admin", "/api/admin/users", {
        email: user.email,
        role,
        reason: "Verify guardian contact permissions",
      });
    if (role === "center") await approveFixtureCenter(request, name, user.id);
    return user;
  };
  const consent = "/api/consent-links";
  const view = async (user, kind = "parent") =>
    (await call(user, consent + "?kind=" + kind)).links;
  const owner = "p5-family-teacher",
    guardian = "p5-guardian",
    peer = "p5-peer",
    student = "p5-first",
    sibling = "p5-second";
  const teacher = await create(owner, "instructor");
  const room = await call(
    owner,
    "/api/classrooms",
    {
      action: "create",
      name: "Family Workshop",
      description: "Isolated lesson",
    },
    201,
  );
  for (const [label, action] of [
    ["accept", "approve"],
    ["decline", "decline"],
    ["withdraw", "withdraw"],
  ]) {
    const user = "p5-invite-" + label;
    const center = await create(user, "center");
    await call(user, consent, {
      kind: "center",
      action: "request",
      email: teacher.email,
    });
    const invitation = (await view(owner, "center")).find(
      (x) => x.id === center.id,
    );
    assert.equal(invitation.status, "pending");
    const decision = {
      kind: "center",
      requesterId: center.id,
      expected: invitation.updatedAt,
    };
    if (action === "withdraw")
      await call(user, consent, {
        kind: "center",
        action,
        targetId: teacher.id,
        expected: invitation.updatedAt,
      });
    else await call(owner, consent, { ...decision, action });
    if (action === "approve") {
      assert.deepEqual((await view(user, "center"))[0].classrooms, []);
      await call(
        user,
        consent,
        {
          kind: "center",
          action: "withdraw",
          targetId: teacher.id,
          expected: invitation.updatedAt,
        },
        409,
      );
      assert.equal((await view(user, "center"))[0].status, "approved");
      await call(owner, consent, {
        kind: "center",
        action: "revoke",
        requesterId: center.id,
      });
    }
    await call(owner, consent, { ...decision, action: "approve" }, 409);
  }
  assert.equal(
    (await call(owner, "/api/classrooms/" + room.id)).room.name,
    "Family Workshop",
  );
  const a = await create(guardian, "parent"),
    b = await create(peer, "parent");
  const first = await create(student, "student", {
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
  const second = await create(sibling);
  await call(student, "/api/classrooms", { action: "join", code: room.code });
  await call(owner, "/api/classrooms/" + room.id + "/members", {
    action: "approve",
    studentId: first.id,
  });
  const attendanceDay = new Date(Date.now() - 86400000)
    .toISOString()
    .slice(0, 10);
  await call(owner, "/api/classrooms/" + room.id + "/attendance", {
    studentId: first.id,
    date: attendanceDay,
    status: "present",
  });
  const assignmentPath = "/api/classrooms/" + room.id + "/assignments";
  const assignment = {
    title: "Family workshop check-in",
    kind: "quiz",
    count: 1,
    difficulty: "all",
    section: "rw",
    durationMinutes: 10,
    operation: randomUUID(),
    materialsDeclaration: "original",
    withholdSolutions: true,
    dueAt: new Date(Date.now() + 2 * 86400000).toISOString(),
    delivery: { whole: true, attempts: 1, preview: [first.id], minutes: 0 },
  };
  const { confirmation } = await call(owner, assignmentPath, {
    ...assignment,
    preview: true,
  });
  await call(owner, assignmentPath, { ...assignment, confirmation }, 201);
  const all = {
    scores: true,
    activity: true,
    assignments: true,
    calendar: true,
    attendance: true,
  };
  const limited = {
    scores: false,
    activity: true,
    assignments: false,
    calendar: false,
    attendance: true,
  };
  for (const [parent, child, permissions] of [
    [a, first, all],
    [a, second, limited],
    [b, first, limited],
    [b, second, all],
  ]) {
    await call(parent.name, consent, {
      kind: "parent",
      action: "request",
      email: child.email,
    });
    await call(child.name, consent, {
      kind: "parent",
      action: "approve",
      requesterId: parent.id,
      permissions,
    });
  }
  const snapshot = async (user) =>
    (await view(user)).find((x) => x.id === first.id);
  const change = (scope, enabled, expected, status = 200) =>
    call(
      student,
      consent,
      {
        action: "sharing",
        kind: "parent",
        requesterId: a.id,
        scope,
        enabled,
        expected,
      },
      status,
    );
  // A slower sibling must not keep a withdrawn first sibling's data alive.
  const delayed = gate(a.id, second.id);
  const slowFamily = view(guardian);
  try {
    for (let i = 0; i < 300 && !delayed.heldAt; i++) await delay(10);
    assert.ok(delayed.heldAt, "Pause during the second learner's grant check");
    await change("scores", false);
  } finally {
    delayed.release();
  }
  const redacted = await slowFamily;
  function assertScoresHidden({ id, ...fields }) {
    // A learner UUID can contain "1250". Verify identity separately and
    // inspect the rest of the response, including any unexpected fields.
    assert.ok(id === first.id || id === second.id);
    assert.doesNotMatch(JSON.stringify(fields), /1250|scoreHistory|latestScore/);
  }
  redacted.forEach(assertScoresHidden);
  assert.deepEqual(
    redacted.find((link) => link.id === second.id).permissions,
    limited,
  );
  await change("scores", true);

  const sharedRevision = (await snapshot(guardian)).updatedAt;
  const changes = await Promise.all(
    ["activity", "attendance"].map((scope) =>
      change(scope, false, sharedRevision, [200, 409]),
    ),
  );
  assert.equal(changes.filter((item) => item.error).length, 1);
  const altered = (await snapshot(guardian)).permissions;
  assert.notEqual(altered.activity, altered.attendance);
  await change(altered.activity ? "attendance" : "activity", true);
  await request(consent + "?kind=parent", {
    user: peer,
    expectedAccountId: a.id,
    status: 409,
  });

  const before = await snapshot(peer);
  assert.deepEqual(before.permissions, limited);
  assert.deepEqual(before.attendance, [
    { roomName: "Family Workshop", date: attendanceDay, status: "present" },
  ]);
  assertScoresHidden(before);
  const report = (status = 200) =>
    call(guardian, "/api/account/report", { studentId: first.id }, status);
  assert.match((await report()).csv, /Recorded score on 2025-11-20.*1250/);
  const live = await snapshot(guardian);
  const pending = gate(a.id);
  const exportAttempt = report(403);
  try {
    for (let i = 0; i < 300 && !pending.heldAt; i++) await delay(10);
    assert.ok(
      pending.heldAt,
      "Report must pause inside the entitlement check.",
    );
    await change("scores", false, live.updatedAt);
  } finally {
    pending.release();
  }
  assert.doesNotMatch(JSON.stringify(await exportAttempt), /1250|csv/);
  await change("scores", true, live.updatedAt, 409);
  assert.doesNotMatch((await report()).csv, /1250|score|accuracy/i);
  await change("scores", true);
  for (const scope of Object.keys(all)) {
    await change(scope, false);
    const projected = await snapshot(guardian);
    assert.deepEqual(projected.permissions, { ...all, [scope]: false });
    assert.equal("scoreHistory" in projected.progress, scope !== "scores");
    assert.equal("practiceWeek" in projected.progress, scope !== "activity");
    assert.equal("calendar" in projected.progress, scope !== "calendar");
    assert.equal("assignments" in projected, scope !== "assignments");
    assert.equal("attendance" in projected, scope !== "attendance");
    await change(scope, true);
  }
  assert.deepEqual(await snapshot(peer), before);
  assert.deepEqual(
    (await view(guardian)).find((x) => x.id === second.id).permissions,
    limited,
  );
  const inbox = "/api/family-contact?room=" + room.id;
  const contact = inbox + "&learner=" + first.id;
  await call(peer, contact, undefined, 403);
  await call(guardian, inbox + "&learner=" + second.id, undefined, 403);
  await call(student, contact, undefined, 403);
  const thread = async () => (await call(guardian, contact)).conversations[0];
  const { ref } = await thread();
  const message = {
    id: randomUUID(),
    confirmed: true,
    text: "Which chapter should we review?",
    ref,
  };
  await call(guardian, contact, { ...message, confirmed: false }, 400);
  await Promise.all([
    call(guardian, contact, message),
    call(guardian, contact, message),
  ]);
  assert.equal((await call(owner, inbox)).conversations[0].messages.length, 1);
  await call(owner, inbox, {
    ...message,
    id: randomUUID(),
    text: "Review chapter two.",
  });
  assert.equal((await thread()).messages[1].text, "Review chapter two.");
  const dispute = {
    action: "open",
    kind: "relationship",
    id: randomUUID(),
    summary: "This request was not expected.",
  };
  await call(guardian, "/api/cases", dispute);
  assert.equal((await call(guardian, "/api/cases", dispute)).cases.length, 1);
  assert.deepEqual((await call(peer, "/api/cases")).cases, []);
  console.log(
    "PASS P47 P33 F09 P51 PA-ATT PA-SUP P08: independent grants, blocked delayed export, private disputes, confirmed messages and exact retry.",
  );
  // Buyer-only local history. No beneficiary credits, checkout or provider calls.
  function giftHistory(state) {
    const buyer = storagePrefix + "billing:v1:buyer:" + a.id;
    const id = "sat_" + "a".repeat(40);
    if (!state) {
      values.delete(buyer);
      values.delete(storagePrefix + "billing:v1:order:" + id);
      return;
    }
    const startsAt = new Date(Date.now() - 86400000).toISOString();
    values.set(buyer, JSON.stringify([id]));
    values.set(
      storagePrefix + "billing:v1:order:" + id,
      JSON.stringify({
        id,
        version: 1,
        buyerId: a.id,
        beneficiaryId: first.id,
        mode: "live",
        plan: {
          id: "fixture",
          name: "Fixture gift",
          features: [],
          durationDays: 2,
        },
        transactions: [],
        createdAt: startsAt,
        updatedAt: startsAt,
        status: state === "active" ? "paid" : "refunded",
        pass: {
          startsAt,
          endsAt: new Date(Date.now() + 86400000).toISOString(),
          state,
        },
      }),
    );
  }
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const browser = await (await import("playwright")).chromium.launch();
    try {
      for (const mode of availableWorkspaceModes.toReversed()) {
        const open = async (user, role, width) => {
          const path =
            role === "student"
              ? "/api/account/workspace-experience"
              : "/api/account/role-experience?role=" + role;
          const { workspaceExperience: previous } = await call(user, path);
          if (previous !== mode)
            await call(
              user,
              path,
              {
                workspaceExperience: mode,
                expectedWorkspaceExperience: previous,
              },
              200,
              "PUT",
            );
          const context = await browser.newContext({
            baseURL: base,
            timezoneId: "UTC",
            reducedMotion: "reduce",
            viewport: { width, height: 900 },
          });
          await context.addCookies([
            {
              name: "sat_session_next",
              value: cookieJars.get(user).split("=")[1],
              url: base,
            },
          ]);
          const page = await context.newPage();
          page.setDefaultTimeout(15000);
          return {
            page,
            context,
            layout: page.locator(
              ".role-layout.role-" +
                role +
                '[data-workspace-variant="' +
                mode +
                '"]',
            ),
          };
        };
        const applicant = "p5-center-" + mode;
        const campus = await create(applicant, "center");
        await call(applicant, consent, {
          action: "request",
          kind: "center",
          email: teacher.email,
        });
        const instructor = await open(owner, "instructor", 768);
        await instructor.page.goto("/?view=instructor-centers");
        const card = instructor.layout
          .locator(".consent-link-card")
          .filter({ hasText: campus.email });
        instructor.page.on("dialog", (dialog) => dialog.accept());
        await card
          .getByRole("button", { name: "Approve", exact: true })
          .press("Enter");
        await card.locator(".consent-status.approved").waitFor();
        assert.deepEqual((await view(applicant, "center"))[0].classrooms, []);
        await checkLayout(
          instructor.page,
          "center-connection",
          card.getByRole("button", { name: "Revoke access", exact: true }),
        );
        await instructor.page.reload();
        await card
          .getByRole("button", { name: "Revoke access", exact: true })
          .press("Enter");
        await card.locator(".consent-status.revoked").waitFor();
        assert.equal((await view(applicant, "center"))[0].status, "revoked");
        assert.equal(
          (await call(owner, "/api/classrooms/" + room.id)).room.name,
          "Family Workshop",
        );
        await instructor.context.close();
        const { page: studentPage, context: studentContext } = await open(
          student,
          "student",
          375,
        );
        await studentPage.goto("/?view=student-parent-access");
        const access = studentPage
          .locator(
            '.role-layout.role-student[data-workspace-variant="' +
              mode +
              '"] .consent-link-card',
          )
          .filter({ hasText: a.email });
        const scores = access.getByRole("checkbox", {
          name: "Scores and accuracy",
        });
        await scores.press("Space");
        await access.getByText(/Numeric results stay private/).waitFor();
        await studentPage.reload();
        await access.getByText(/Numeric results stay private/).waitFor();
        assert.equal(
          (await snapshot(guardian)).progress.scoreHistory,
          undefined,
        );
        assert.deepEqual((await snapshot(peer)).permissions, limited);
        await scores.press("Space");
        await access
          .getByText(/Released numeric results are included/)
          .waitFor();
        await studentContext.close();
        // A new login in each design must reopen the saved household and grants.
        await request("/api/auth/login", {
          user: guardian,
          method: "POST",
          body: { email: a.email, password: "test-family-password" },
          ip: mode === "ai" ? "192.0.2.213" : "192.0.2.214",
        });
        const { page, context, layout } = await open(guardian, "parent", 390);
        page.on("dialog", (dialog) => dialog.accept());
        const browserErrors = [];
        page.on("pageerror", (error) => browserErrors.push(error.message));
        const choose = layout.getByLabel("Choose a connected learner");
        await page.goto("/?view=dashboard");
        await choose.selectOption(first.id);
        const score = layout.getByText("1,250", { exact: true });
        // The overview groups thousands. Progress and report views can show
        // the same total without a separator. Neither may survive withdrawal.
        const privateScore = layout.getByText(/^1,?250$/);
        await score.waitFor();
        await choose.selectOption(second.id);
        await privateScore.waitFor({ state: "detached" });
        await checkLayout(page, "parent-overview", choose);
        const week = layout.getByRole("region", {
          name: "Weekly practice summary",
        });
        await week.getByText("Weekly practice for " + second.name).waitFor();
        await context.setOffline(true);
        await week.waitFor({ state: "detached" });
        await context.setOffline(false);
        await choose.selectOption(first.id);
        await score.waitFor();
        await page.route(
          "**/api/consent-links?kind=parent",
          (route) => route.abort("failed"),
          { times: 1 },
        );
        await layout
          .locator(".family-workspace")
          .getByRole("button", { name: "Refresh", exact: true })
          .click();
        await layout.getByText("Family connections unavailable").waitFor();
        await privateScore.waitFor({ state: "detached" });
        await layout
          .locator(".family-workspace")
          .getByRole("button", { name: "Retry", exact: true })
          .click();
        await score.waitFor();

        await page.goto("/?view=parent-notifications");
        await choose.selectOption(first.id);
        await layout
          .getByText("No confirmed gift passes from your account.", {
            exact: true,
          })
          .waitFor();
        const gift = layout.getByText(/Fixture gift · Active until/);
        const checkGifts = layout.getByRole("button", {
          name: "Refresh gift passes",
        });
        giftHistory("active");
        await checkGifts.press("Enter");
        await checkLayout(page, "notifications", choose);
        await gift.waitFor();
        assert.deepEqual((await call(peer, "/api/billing")).orders, []);
        await choose.selectOption(second.id);
        await gift.waitFor({ state: "detached" });
        await layout.getByText("No classroom updates shared.").waitFor();
        assert.equal(await layout.getByText(/Score reminder ·/).count(), 0);
        await choose.selectOption(first.id);
        await gift.waitFor();
        giftHistory("revoked");
        await checkGifts.press("Enter");
        await layout.getByText("Fixture gift · Revoked").waitFor();
        giftHistory(null);
        const reminder = layout
          .locator("form")
          .filter({ hasText: "Score reminder · " + first.name });
        const tomorrow = new Date(Date.now() + 86400000)
          .toISOString()
          .slice(0, 16);
        await reminder.getByRole("textbox").fill(tomorrow);
        await reminder
          .getByRole("button", { name: "Schedule reminder" })
          .press("Enter");
        await reminder.getByText(/Scheduled for/).waitFor();
        await page.reload();
        await reminder.getByText(/Scheduled for/).waitFor();
        assert.equal(
          (await snapshot(guardian)).scoreReminder,
          Date.parse(tomorrow + "Z"),
        );
        await change("scores", false);
        await reminder.waitFor({ state: "detached" });
        await change("scores", true);
        await reminder
          .getByRole("button", { name: "Schedule reminder" })
          .waitFor();
        assert.equal((await snapshot(guardian)).scoreReminder, undefined);

        await page.goto("/?view=parent-children");
        await layout
          .getByText("Report a problem or check a request", { exact: true })
          .press("Enter");
        await layout.getByText(dispute.summary, { exact: true }).waitFor();
        const desk = layout.locator(".support-desk");
        await checkLayout(
          page,
          "support",
          desk.getByRole("combobox", { name: "Category" }),
        );
        const issue = "Check family access for " + mode;
        await desk
          .getByRole("combobox", { name: "Category" })
          .selectOption("relationship");
        await desk.getByRole("textbox", { name: "What happened?" }).fill(issue);
        await desk
          .getByRole("button", { name: "Submit report" })
          .press("Enter");
        await desk.getByText(issue, { exact: true }).waitFor();
        assert.deepEqual((await call(peer, "/api/cases")).cases, []);

        const invited = await create("new-learner-" + mode);
        await layout.locator("#family-invite-email").fill(invited.email);
        await layout
          .getByRole("button", { name: "Request connection", exact: true })
          .press("Enter");
        const pendingCard = layout
          .locator(".consent-link-card")
          .filter({ hasText: invited.email });
        await pendingCard.locator(".consent-status.pending").waitFor();
        assert.ok(
          await pendingCard
            .getByRole("button", { name: "Resend invitation" })
            .isDisabled(),
        );
        assert.equal(
          await pendingCard
            .getByRole("button", { name: "View progress" })
            .count(),
          0,
        );
        await page.reload();
        await layout
          .getByText("Report a problem or check a request", { exact: true })
          .press("Enter");
        await desk.getByText(issue, { exact: true }).waitFor();
        const invitedPage = await open(invited.name, "student", 320);
        invitedPage.page.on("dialog", (dialog) => dialog.accept());
        await invitedPage.page.goto("/?view=student-parent-access");
        const consentCard = invitedPage.layout
          .locator(".consent-link-card")
          .filter({ hasText: a.email });
        await consentCard.locator(".consent-status.pending").waitFor();
        assert.equal(await consentCard.getByRole("checkbox").count(), 5);
        assert.equal(await consentCard.locator("input:checked").count(), 0);
        await consentCard
          .getByRole("checkbox", { name: "Class attendance" })
          .press("Space");
        await consentCard
          .getByRole("button", { name: "Approve", exact: true })
          .press("Enter");
        await pendingCard.locator(".consent-status.approved").waitFor();
        await pendingCard.getByText(/Shared · attendance\./).waitFor();
        const invitation = (await view(guardian)).find(
          (item) => item.id === invited.id,
        );
        assert.deepEqual(invitation.permissions, {
          ...limited,
          activity: false,
        });
        await pendingCard
          .getByRole("button", { name: "View progress" })
          .press("Enter");
        const attendance = layout.locator("section.family-insight").filter({
          has: page.getByRole("heading", { name: "Attendance", exact: true }),
        });
        await attendance.waitFor();
        assert.match(await attendance.innerText(), /No attendance recorded\.$/);
        assert.equal(await choose.inputValue(), invited.id);
        await consentCard
          .getByRole("button", { name: "Revoke access", exact: true })
          .press("Enter");
        await layout
          .getByText(/previous connection is no longer available/)
          .waitFor();
        assert.equal(await choose.inputValue(), "");
        await privateScore.waitFor({ state: "detached" });
        await call(
          guardian,
          "/api/account/report",
          { studentId: invited.id },
          403,
        );
        await invitedPage.context.close();
        await page.goto("/?view=parent-progress");
        await choose.selectOption(first.id);
        const history = layout.getByRole("region", {
          name: "Recorded score history",
        });
        await history.getByText(/1250 points/).waitFor();
        await layout.getByText(/Family Workshop · present/).waitFor();
        for (const theme of ["dark", "light"]) {
          const display = "/api/account/display?role=parent";
          const current = await call(guardian, display);
          await call(
            guardian,
            display,
            { patch: { theme }, expected: { theme: current.theme } },
            200,
            "PUT",
          );
          await page.reload();
          await layout
            .and(page.locator('[data-workspace-theme="' + theme + '"]'))
            .waitFor();
          await choose.selectOption(first.id);
          await history.getByText(/1250 points/).waitFor();
          for (const width of [320, 375, 390, 768, 1366, 1600]) {
            await page.setViewportSize({ width, height: 900 });
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 2,
              ),
            );
          }
          await choose.focus();
          assert.ok(
            await choose.evaluate((node) => node === document.activeElement),
          );
          assert.ok(
            await page.evaluate(async () => {
              document.body.style.zoom = "200%";
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              );
              const fits =
                document.documentElement.scrollWidth <= innerWidth + 2;
              document.body.style.zoom = "";
              return (
                fits && matchMedia("(prefers-reduced-motion: reduce)").matches
              );
            }),
            mode +
              " " +
              theme +
              " family progress at 200% zoom with reduced motion",
          );
        }
        const exportButton = layout.getByRole("button", {
          name: "Export progress report",
        });
        const download = page.waitForEvent("download");
        await exportButton.press("Enter");
        assert.match(
          await readFile(await (await download).path(), "utf8"),
          /Recorded score on 2025-11-20.*1250/,
        );
        const intercepted = Promise.withResolvers();
        const release = Promise.withResolvers();
        await page.route(
          "**/api/account/report",
          async (route) => {
            const response = await route.fetch();
            intercepted.resolve();
            await release.promise;
            await route.fulfill({ response });
          },
          { times: 1 },
        );
        const leaked = [];
        page.on("download", (file) => leaked.push(file.suggestedFilename()));
        await exportButton.press("Enter");
        try {
          await Promise.race([
            intercepted.promise,
            delay(9000).then(() => {
              throw Error("Report did not reach the network gate");
            }),
          ]);
          await choose.selectOption(second.id);
        } finally {
          release.resolve();
        }
        await exportButton.waitFor();
        assert.deepEqual(leaked, []);
        await history.waitFor({ state: "detached" });
        await page.goto("/?view=parent-assignments");
        await choose.selectOption(first.id);
        const task = layout.getByRole("heading", {
          name: assignment.title,
          exact: true,
        });
        await task.waitFor();
        await choose.selectOption(second.id);
        const privateWork = layout.getByRole("heading", {
          name: "Assignment sharing is off",
        });
        await privateWork.waitFor();
        await task.waitFor({ state: "detached" });
        await choose.selectOption(first.id);
        await task.waitFor();
        await change("assignments", false);
        await privateWork.waitFor();
        await task.waitFor({ state: "detached" });
        await change("assignments", true);
        await task.waitFor();
        await page.goto("/?view=parent-calendar");
        await choose.selectOption(first.id);
        await checkLayout(page, "shared-calendar", choose);
        await layout.getByText(assignment.title + " due").waitFor();
        await layout
          .locator("summary")
          .filter({ hasText: "Family Workshop" })
          .first()
          .press("Enter");
        await layout
          .getByText("Contact instructor", { exact: true })
          .press("Enter");
        const note = "Review plan for " + mode;
        await layout.getByLabel(/Message about p5-first/).fill(note);
        await checkLayout(
          page,
          "family-message",
          layout.getByLabel(/Message about p5-first/),
        );
        await layout.getByRole("button", { name: "Preview message" }).click();
        assert.ok(!(await thread()).messages.some((m) => m.text === note));
        await layout.getByRole("button", { name: "Confirm and send" }).click();
        await layout
          .locator("span[dir=auto]")
          .filter({ hasText: note })
          .waitFor();
        assert.equal(
          (await thread()).messages.filter((m) => m.text === note).length,
          1,
        );
        await choose.selectOption(second.id);
        await layout
          .getByText(note, { exact: true })
          .waitFor({ state: "detached" });
        await page.reload();
        await choose.selectOption(first.id);
        await layout.getByText(assignment.title + " due").waitFor();
        await layout
          .locator("summary")
          .filter({ hasText: "Family Workshop" })
          .first()
          .press("Enter");
        await layout
          .getByText("Contact instructor", { exact: true })
          .press("Enter");
        await layout.getByText(note, { exact: true }).waitFor();
        await change("calendar", false);
        await layout
          .getByText(note, { exact: true })
          .waitFor({ state: "detached", timeout: 3000 });
        await layout.getByText("Calendar sharing is off.").waitFor();
        assert.equal(
          await layout.getByText(assignment.title + " due").count(),
          0,
        );
        await change("calendar", true);
        await layout.getByText(assignment.title + " due").waitFor();
        // Simulate an account change in another tab while this one stays open.
        await context.addCookies([
          {
            name: "sat_session_next",
            value: cookieJars.get(peer).split("=")[1],
            url: base,
          },
        ]);
        // The browser sends the mounted owner as well as the account ID.
        // sessions.ts rejects that stale owner before the route-level 409
        // check exercised above by the separate API-only request.
        const rejected = page.waitForResponse(
          (response) =>
            response.url() === base + "/api/consent-links?kind=parent",
        );
        await layout
          .locator(".family-workspace")
          .getByRole("button", { name: "Refresh", exact: true })
          .press("Enter");
        const denied = await rejected;
        assert.equal(denied.status(), 401);
        assert.equal(
          denied.request().headers()["x-sat-owner"],
          a.id + ":parent",
        );
        assert.equal((await denied.json()).links, undefined);
        await page
          .getByRole("heading", { name: "Your session expired" })
          .waitFor();
        await layout
          .getByText(assignment.title + " due")
          .waitFor({ state: "detached" });
        assert.deepEqual(leaked, []);
        await context.close();
        assert.deepEqual(browserErrors, []);
        console.log(
          "PASS " +
            mode +
            " P47 P33 F09 P49 P50 P51 P52 P53 P54 PA-ATT PA-SUP P08: center approval and revocation, score controls, switching, contact and reload.",
        );
      }
    } finally {
      await browser.close();
    }
  }
  const current = await thread();
  const held = gate(a.id, undefined, "academy-room:" + room.id);
  const interrupted = call(
    guardian,
    contact,
    { ...message, ref: current.ref, id: randomUUID() },
    403,
  );
  try {
    for (let i = 0; i < 300 && !held.heldAt; i++) await delay(10);
    assert.ok(held.heldAt, "Contact must pause during the conditional save.");
    await change("assignments", false);
  } finally {
    held.release();
  }
  assert.doesNotMatch(
    JSON.stringify(await interrupted),
    /chapter|conversations/,
  );
  await call(guardian, contact, message, 403);
  assert.deepEqual((await call(owner, inbox)).conversations, []);
  await change("assignments", true);
  assert.deepEqual((await thread()).messages, []);
  await call(guardian, contact, message, 403);
}
