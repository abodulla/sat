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
  const before = await snapshot(peer);
  assert.deepEqual(before.permissions, limited);
  assert.deepEqual(before.attendance, [
    { roomName: "Family Workshop", date: attendanceDay, status: "present" },
  ]);
  assert.doesNotMatch(JSON.stringify(before), /1250|scoreHistory/);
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
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const browser = await (await import("playwright")).chromium.launch();
    try {
      for (const mode of ["dynamic", "ai"]) {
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
        const { page, context, layout } = await open(guardian, "parent", 390);
        const choose = layout.getByLabel("Choose a connected learner");
        await page.goto("/?view=dashboard");
        await choose.selectOption(first.id);
        const score = layout.getByText("1250", { exact: true });
        await score.waitFor();
        await choose.selectOption(second.id);
        await score.waitFor({ state: "detached" });
        const week = layout.getByRole("region", {
          name: "Weekly practice summary",
        });
        await week.getByText("Weekly practice for " + second.name).waitFor();
        await context.setOffline(true);
        await week.waitFor({ state: "detached" });
        await context.setOffline(false);
        await choose.selectOption(first.id);
        await score.waitFor();
        await page.goto("/?view=parent-notifications");
        await choose.selectOption(first.id);
        await layout
          .getByText("No confirmed gift passes from your account.", {
            exact: true,
          })
          .waitFor();
        await page.goto("/?view=parent-children");
        await layout
          .getByText("Report a problem or check a request", { exact: true })
          .press("Enter");
        await layout.getByText(dispute.summary, { exact: true }).waitFor();
        await page.goto("/?view=parent-progress");
        await choose.selectOption(first.id);
        const history = layout.getByRole("region", {
          name: "Recorded score history",
        });
        await history.getByText(/1250 points/).waitFor();
        await layout.getByText(/Family Workshop · present/).waitFor();
        for (const width of [320, 375, 390, 768, 1366, 1600]) {
          await page.setViewportSize({ width, height: 900 });
          assert.ok(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth + 2,
            ),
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
        await page.goto("/?view=parent-calendar");
        await choose.selectOption(first.id);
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
        await change("calendar", true);
        await context.close();
        console.log(
          "PASS " +
            mode +
            " P47 P33 P49 P51 PA-ATT PA-SUP P08: center approval and revocation, score controls, switching, contact and reload.",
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
