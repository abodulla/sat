import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import { checkAssistance } from "./phase8-agent.mjs";
import { checkLayout } from "./phase5-layout.mjs";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

export async function verifyCommunication({
  request,
  registerAccount,
  base,
  cookieJars,
  values,
  storagePrefix,
  gate,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const accounts = {
    admin: (await request("/api/auth/me", { user: "admin" })).user,
  };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, {
      user,
      body,
      status,
      method,
      expectedAccountId: accounts[user].id,
    });
  const teacher = "comm-teacher",
    learner = "comm-learner",
    peer = "comm-peer",
    guardian = "comm-parent";
  for (const user of [teacher, learner, peer, guardian]) {
    accounts[user] = (
      await registerAccount(user, {
        name: user,
        email: user + "@example.test",
        password: "family-updates-password",
        role: user === guardian ? "parent" : "student",
      })
    ).user;
  }
  await call("admin", "/api/admin/users", {
    role: "instructor",
    email: accounts[teacher].email,
    reason: "Office hours and family appointments",
  });
  const room = await call(
    teacher,
    "/api/classrooms",
    {
      action: "create",
      name: "Communication workshop",
      description: "Fictional office hours",
    },
    201,
  );
  for (const user of [learner, peer]) {
    await call(user, "/api/classrooms", { action: "join", code: room.code });
    await call(teacher, "/api/classrooms/" + room.id + "/members", {
      action: "approve",
      studentId: accounts[user].id,
    });
  }
  const consent = "/api/consent-links";
  const a = accounts[guardian].id,
    b = accounts[learner].id;
  await call(guardian, consent, {
    kind: "parent",
    action: "request",
    email: accounts[learner].email,
  });
  await call(learner, consent, {
    kind: "parent",
    action: "approve",
    requesterId: a,
    permissions: {
      scores: true,
      activity: true,
      calendar: true,
      assignments: true,
      attendance: false,
    },
  });
  const getGrant = async () =>
    (await call(guardian, consent + "?kind=parent")).links.find(
      (l) => l.id === b,
    );
  const grant = await getGrant();
  const url =
    "/api/family-board?" +
    new URLSearchParams({ learner: b, guardian: a, consent: grant.updatedAt });
  const dates = [2, 10].map((d) =>
    new Date(Date.now() + 86400000 * d).toISOString().slice(0, 10),
  );
  const registry = storagePrefix + "verified-sat-dates:v1";
  const reviewed = dates.map((day, i) => ({
    day,
    status: "approved",
    revision: "fixture-" + i,
  }));
  values.set(
    registry,
    JSON.stringify([
      ...reviewed,
      null,
      "2000-02-31",
      "2001-01-01",
      { day: "2076-01-01", status: "withdrawn", revision: "removed" },
    ]),
  );
  const key =
    storagePrefix + ["family-board:v1", b, a, grant.requestedAt].join(":");
  const stored = () => JSON.parse(values.get(key));
  const board = (user, body, status) => call(user, url, body, status);
  await board(peer, undefined, 403);
  const exam = {
    action: "exam",
    confirm: true,
    zone: "Asia/Tokyo",
    revision: "new",
  };
  await board(learner, { ...exam, day: "2076-01-01" }, 400);
  assert.deepEqual((await board(learner)).dates, dates);
  await board(learner, { ...exam, day: dates[0], review: "superseded" }, 409);
  await board(
    learner,
    { ...exam, day: dates[0], review: reviewed[0].revision, zone: "+07:00" },
    400,
  );
  await board(
    learner,
    { ...exam, day: dates[0], review: reviewed[0].revision, confirm: false },
    400,
  );
  const scheduled = await board(learner, {
    ...exam,
    day: dates[0],
    review: reviewed[0].revision,
  });
  assert.equal(scheduled.exam.zone, "Asia/Tokyo");
  const prefs = {
    action: "preferences",
    weekly: true,
    day: 0,
    hour: 0,
    quietFrom: 0,
    quietTo: 0,
    urgent: false,
    zone: "America/New_York",
    exam: scheduled.exam.id,
    revision: scheduled.revision,
  };
  await board(learner, prefs, 403);
  const saved = await board(guardian, prefs);
  assert.ok(saved.messages.some((m) => m.includes("Weekly update")));
  await Promise.all([board(guardian), board(guardian)]);
  assert.equal(stored().outbox.length, 1);
  assert.deepEqual(Object.keys(stored().outbox[0]).sort(), [
    "at",
    "key",
    "kind",
  ]);
  await board(guardian, prefs, 409);
  const correction = await board(learner, {
    ...exam,
    revision: saved.revision,
    day: dates[1],
    review: reviewed[1].revision,
  });
  assert.equal((await board(guardian)).prefs.exam, undefined);
  assert.equal(correction.exam.day, dates[1]);
  await board(guardian, { ...prefs, revision: correction.revision }, 409);
  const opted = await board(guardian, {
    ...prefs,
    revision: correction.revision,
    exam: correction.exam.id,
  });
  values.set(registry, JSON.stringify([reviewed[0]]));
  const withdrawn = await board(guardian);
  assert.equal(withdrawn.exam, undefined);
  assert.equal(withdrawn.prefs.exam, undefined);
  assert.notEqual(withdrawn.revision, opted.revision);
  values.set(registry, JSON.stringify(reviewed));
  assert.equal((await board(learner)).exam, undefined);
  const reset = await board(learner, {
    ...exam,
    revision: withdrawn.revision,
    day: dates[1],
    review: reviewed[1].revision,
  });
  const task = await board(guardian, {
    action: "task",
    index: 1,
    done: true,
    revision: reset.revision,
  });
  assert.equal((await board(learner)).tasks[1], true);
  await board(learner, {
    action: "task",
    index: 1,
    done: false,
    revision: task.revision,
  });
  const beforeRace = await board(learner);
  const raceTasks = await Promise.all(
    [guardian, learner].map((u, i) =>
      board(
        u,
        {
          action: "task",
          index: i + 2,
          done: true,
          revision: beforeRace.revision,
        },
        [200, 409],
      ),
    ),
  );
  assert.equal(raceTasks.filter((result) => result.tasks).length, 1);
  const afterRace = await board(guardian);
  assert.equal(afterRace.tasks.filter(Boolean).length, 1);
  await board(learner, {
    action: "task",
    index: afterRace.tasks.indexOf(false, 2),
    done: true,
    revision: afterRace.revision,
  });
  assert.deepEqual((await board(guardian)).tasks, [false, false, true, true]);
  const plain = url + "&summary=1";
  await call(peer, plain, undefined, 403);
  await call(learner, plain, undefined, 403);
  await call(guardian, plain, prefs, 403);
  const brief = await call(guardian, plain);
  assert.deepEqual(Object.keys(brief), ["summary"]);
  assert.match(brief.summary, /questions and/);
  assert.ok(JSON.stringify(brief).length < 512);
  const meetings = (user, data, status) =>
    call(
      user,
      "/api/family-meetings" +
        (user === teacher
          ? ""
          : "?learner=" + (user === guardian ? b : accounts[user].id)),
      data ? { roomId: room.id, ...data } : undefined,
      status,
    );
  const slot = async (user, id) =>
    (await meetings(user)).offices
      .find((o) => o.id === room.id)
      .slots.find((s) => s.id === id);
  const offer = async (hours, office = false) =>
    (
      await meetings(teacher, {
        action: "offer",
        start: Date.now() + hours * 3600000,
        minutes: 30,
        office,
      })
    ).offices
      .find((o) => o.id === room.id)
      .slots.at(-1);
  const office = await offer(24, true);
  const book = { action: "book", id: office.id, revision: office.revision };
  await meetings(peer, book, 409);
  const race = await Promise.all(
    [learner, peer].map((u) =>
      meetings(u, { ...book, confirm: true }, [200, 409]),
    ),
  );
  assert.equal(race.filter((r) => r.offices).length, 1);
  const [winner, waiting] = race[0].offices ? [learner, peer] : [peer, learner];
  const act = async (user, id, action, fields = {}, status) =>
    meetings(
      user,
      { id, action, revision: (await slot(user, id)).revision, ...fields },
      status,
    );
  await act(waiting, office.id, "wait");
  await act(winner, office.id, "cancel");
  assert.equal((await slot(waiting, office.id)).offered, true);
  await act(winner, office.id, "book", { confirm: true }, 409);
  await act(waiting, office.id, "book", { confirm: true });
  assert.equal((await slot(waiting, office.id)).booked, true);
  await act(waiting, office.id, "cancel");
  const first = await offer(25),
    second = await offer(26);
  assert.equal(await slot(learner, first.id), undefined);
  await act(guardian, first.id, "book");
  await act(guardian, first.id, "move", {
    to: second.id,
    toRevision: second.revision,
    confirm: true,
  });
  assert.equal((await slot(teacher, first.id)).booked, false);
  await act(guardian, second.id, "agenda", { text: "Discuss practice pacing" });
  assert.deepEqual((await slot(teacher, second.id)).agenda, [
    "Discuss practice pacing",
  ]);
  await act(teacher, second.id, "propose", {
    text: "Organize a practice session",
    due: dates[1],
    owner: "family",
  });
  const item = (await slot(guardian, second.id)).actions[0].id;
  await act(teacher, second.id, "accept", { item }, 409);
  const approve = {
    id: second.id,
    revision: (await slot(guardian, second.id)).revision,
    item,
    action: "accept",
  };
  const approvals = await Promise.all(
    [1, 2].map(() => meetings(guardian, approve, [200, 409])),
  );
  assert.equal(approvals.filter((r) => r.offices).length, 1);
  await act(teacher, second.id, "complete", { item }, 409);
  await act(guardian, second.id, "complete", { item });
  await act(guardian, second.id, "complete", { item }, 409);
  assert.equal((await slot(teacher, second.id)).actions[0].state, "complete");
  const stale = (await slot(guardian, second.id)).revision;
  await act(guardian, second.id, "cancel");
  await meetings(
    guardian,
    { id: second.id, revision: stale, action: "agenda", text: "Stale note" },
    409,
  );
  assert.equal((await slot(teacher, second.id)).actions, undefined);
  assert.equal((await slot(teacher, second.id)).agenda, undefined);
  if (process.env.SAT_BROWSER_TESTS === "1") {
    const browser = await (
      await import("playwright")
    ).chromium.launch({
      executablePath: process.env.SAT_TEST_CHROMIUM || undefined,
    });
    try {
      // Both visits exercise state carried forward on the same account.
      for (const [visit, mode] of [availableWorkspaceModes.at(-1), "ai"].entries()) {
        const errors = [];
        const display = async (theme) => {
          const path = "/api/account/display?role=parent";
          const current = await call(guardian, path);
          if (current.theme !== theme)
            await call(
              guardian,
              path,
              { patch: { theme }, expected: { theme: current.theme } },
              200,
              "PUT",
            );
        };
        await display("light");
        const open = async (user, view, width) => {
          const path =
            user === learner || user === peer
              ? "/api/account/workspace-experience"
              : "/api/account/role-experience?role=" +
                (user === teacher ? "instructor" : "parent");
          const { workspaceExperience: before } = await call(user, path);
          if (before !== mode)
            await call(
              user,
              path,
              {
                workspaceExperience: mode,
                expectedWorkspaceExperience: before,
              },
              200,
              "PUT",
            );
          const context = await browser.newContext({
            baseURL: base,
            reducedMotion: "reduce",
            viewport: { width, height: 920 },
          });
          await context.addCookies([
            {
              name: "sat_session_next",
              value: cookieJars.get(user).split("=")[1],
              url: base,
            },
          ]);
          const page = await context.newPage();
          page.on("pageerror", (e) => errors.push(e.message));
          page.setDefaultTimeout(15000);
          page.on("dialog", (dialog) => dialog.accept());
          await page.goto("/?view=" + view);
          await page
            .locator('.role-layout[data-workspace-variant="' + mode + '"]')
            .waitFor();
          return page;
        };
        const page = await open(
          learner,
          "student-teachers",
          visit === 0 ? 375 : 768,
        );
        const roomToggle = page
          .locator("summary")
          .filter({ hasText: "Communication workshop" });
        await roomToggle.press("Enter");
        await checkLayout(
          page,
          "office-hours",
          page.getByRole("button", { name: "Book meeting" }),
        );
        await page.getByRole("button", { name: "Book meeting" }).press("Enter");
        await page.getByRole("button", { name: "Cancel booking" }).waitFor();
        assert.equal((await slot(learner, office.id)).booked, true);
        const other = await open(peer, "student-teachers", 1366);
        const otherRoom = other
          .locator("summary")
          .filter({ hasText: "Communication workshop" });
        await otherRoom.press("Enter");
        await other
          .getByRole("button", { name: "Join waiting list" })
          .press("Enter");
        await other
          .getByRole("button", { name: "Leave waiting list" })
          .waitFor();
        assert.equal((await slot(peer, office.id)).waiting, true);
        await page.reload();
        await roomToggle.press("Enter");
        await page
          .getByRole("button", { name: "Cancel booking" })
          .press("Enter");
        await page.getByRole("button", { name: "Join waiting list" }).waitFor();
        await other.reload();
        await otherRoom.press("Enter");
        await other
          .getByRole("button", { name: "Confirm released place" })
          .press("Enter");
        await other.getByRole("button", { name: "Cancel booking" }).waitFor();
        assert.equal((await slot(peer, office.id)).booked, true);
        await other
          .getByRole("button", { name: "Cancel booking" })
          .press("Enter");
        await other.getByRole("button", { name: "Book meeting" }).waitFor();
        await other.context().close();
        await page.goto("/?view=student-parent-access");
        await page
          .locator("summary")
          .filter({ hasText: "Share with " })
          .press("Enter");
        const publish = async (index) => {
          const next = page.waitForResponse(
            (r) =>
              r.url().includes("/api/family-board?") &&
              r.request().method() === "POST",
          );
          const zone = page.getByRole("combobox", {
            name: "Time zone",
            exact: true,
          });
          await zone.selectOption("Asia/Tokyo");
          await page
            .getByRole("combobox", { name: "Published SAT date", exact: true })
            .selectOption(dates[index]);
          await page
            .getByRole("button", { name: "Confirm exam date" })
            .press("Enter");
          const response = await next;
          assert.equal(response.status(), 200);
          assert.equal((await response.json()).exam.day, dates[index]);
          await page.getByText(/Scheduled SAT .*Asia\/Tokyo/).waitFor();
          assert.equal((await board(guardian)).prefs.exam, undefined);
        };
        if (visit === 1) {
          await page
            .getByRole("button", { name: "Remove exam date" })
            .press("Enter");
          await page
            .getByText(/Scheduled SAT ·/)
            .waitFor({ state: "detached" });
          assert.equal((await board(guardian)).exam, undefined);
        }
        await publish(visit === 0 ? 0 : 1);
        if (visit === 1) {
          const check = page.getByLabel(/Check the admission ticket/);
          await check.press("Space");
          await page.waitForFunction(
            (el) => el.checked && !el.matches(":disabled"),
            await check.elementHandle(),
          );
        }
        await checkLayout(
          page,
          "student-sharing",
          page.getByLabel("Weekly conversation starter"),
        );
        const messages = [];
        for (const [label, phrase] of [
          ["Weekly conversation starter", "tricky question"],
          ["Celebrate an achievement", "check my work"],
        ]) {
          await page.getByLabel(label).selectOption("1");
          const preview = page
            .locator("blockquote")
            .filter({ hasText: phrase });
          const message = await preview.innerText();
          assert.ok(!(await board(guardian)).messages.includes(message));
          await page
            .getByRole("button", { name: "Send to this guardian" })
            .press("Enter");
          await page
            .locator("fieldset p")
            .filter({ hasText: phrase })
            .waitFor();
          assert.ok((await board(guardian)).messages.includes(message));
          messages.push(message);
        }
        await page.context().close();
        const parent = await open(guardian, "dashboard", 390);
        await parent
          .getByText("Family SAT guide", { exact: true })
          .press("Enter");
        await parent
          .getByText(/Only College Board issues official SAT scores/)
          .waitFor();
        await parent
          .locator('.role-layout[data-workspace-theme="light"]')
          .waitFor();
        await display("dark");
        await parent.goto("/?view=parent-notifications");
        await parent
          .locator('.role-layout[data-workspace-theme="dark"]')
          .waitFor();
        const expand = parent.getByText("Family updates and exam preparation", {
          exact: true,
        });
        await expand.press("Enter");
        for (const message of messages)
          await parent.getByText(message, { exact: true }).waitFor();
        const boardPanel = parent.locator("details").filter({ has: expand });
        const fit = async (width, zoom) => {
          await parent.setViewportSize({ width, height: 920 });
          await parent.evaluate((z) => (document.body.style.zoom = z), zoom);
          assert.ok(
            await boardPanel.evaluate(
              (el) => el.scrollWidth <= el.clientWidth + 2,
            ),
            mode + " family board overflow at " + width + " zoom " + zoom,
          );
        };
        for (const [width, zoom] of [
          [320, "100%"],
          [768, "100%"],
          [1366, "200%"],
          [390, "100%"],
        ])
          await fit(width, zoom);
        await parent.route(
          "**/api/family-board?*summary=1",
          (route) => route.abort("failed"),
          { times: 1 },
        );
        await parent
          .getByRole("button", { name: "Use text-only summary" })
          .press("Enter");
        await boardPanel.getByRole("alert").waitFor();
        assert.equal(
          await boardPanel.getByText(messages[0], { exact: true }).count(),
          0,
        );
        await boardPanel.getByRole("button", { name: "Retry" }).press("Enter");
        const briefText = boardPanel.getByText(
          /practice sessions, .*questions and/,
        );
        await briefText.waitFor();
        await parent.context().setOffline(true);
        await briefText.waitFor({ state: "detached" });
        await parent.context().setOffline(false);
        await expand.waitFor();
        if (!(await boardPanel.evaluate((el) => el.open)))
          await expand.press("Enter");
        if (
          await parent
            .getByRole("button", { name: "Use text-only summary" })
            .count()
        )
          await parent
            .getByRole("button", { name: "Use text-only summary" })
            .press("Enter");
        await briefText.waitFor();
        await parent
          .getByRole("button", { name: "Show all updates" })
          .press("Enter");
        const checkbox = parent.getByLabel(/Check the admission ticket/);
        await checkbox.waitFor();
        const staleTask = await board(learner);
        await board(learner, {
          action: "task",
          index: 1,
          done: true,
          revision: staleTask.revision,
        });
        await checkbox.press("Space");
        await boardPanel.getByText(/This family board changed/).waitFor();
        await boardPanel.getByRole("button", { name: "Retry" }).press("Enter");
        await checkbox.waitFor();
        assert.equal(
          await parent.getByLabel(/Check the ID requirements/).isChecked(),
          true,
        );
        assert.equal(await checkbox.isChecked(), visit === 1);
        await checkbox.press("Space");
        await parent.getByText("Family updates saved.").waitFor();
        assert.equal((await board(learner)).tasks[0], visit === 0);
        const optIn = parent.getByLabel("Remind me the day before this exam");
        assert.equal(await optIn.isChecked(), false);
        await optIn.press("Space");
        const urgent = parent.getByLabel(/Allow urgent exam reminders/);
        if (!(await urgent.isChecked())) await urgent.press("Space");
        await boardPanel
          .getByRole("combobox", { name: "Quiet hours start" })
          .selectOption("21");
        await boardPanel
          .getByRole("combobox", { name: "Quiet hours end" })
          .selectOption("8");
        const hour = visit === 0 ? "6" : "9";
        await parent
          .getByRole("combobox", { name: "Summary time" })
          .selectOption(hour);
        await parent
          .getByRole("button", { name: "Save reminder preferences" })
          .press("Enter");
        await parent.waitForFunction(
          (h) =>
            document.querySelector("select[name=hour]")?.value === h &&
            !document.querySelector("select[name=hour]").closest("fieldset")
              .disabled,
          hour,
        );
        assert.equal((await board(guardian)).prefs.hour, Number(hour));
        await parent.reload();
        await expand.press("Enter");
        assert.equal(await checkbox.isChecked(), visit === 0);
        assert.equal(await optIn.isChecked(), true);
        const optedIn = await board(guardian);
        assert.equal(optedIn.prefs.exam, optedIn.exam.id);
        assert.equal(optedIn.prefs.urgent, true);
        assert.equal(optedIn.prefs.quietFrom, 21);
        assert.equal(optedIn.prefs.quietTo, 8);
        assert.equal(
          await parent
            .getByRole("combobox", { name: "Summary time" })
            .inputValue(),
          hour,
        );
        await parent.goto("/?view=parent-calendar");
        const meetingsPanel = (p) =>
          p
            .locator("section.family-insight")
            .filter({ hasText: "Family meetings" });
        const expandRoom = async (p) =>
          meetingsPanel(p)
            .locator("summary")
            .filter({ hasText: "Communication workshop" })
            .press("Enter");
        const noteToggle = (p) =>
          meetingsPanel(p).getByText("Shared agenda and follow-up", {
            exact: true,
          });
        await expandRoom(parent);
        await meetingsPanel(parent)
          .getByRole("button", { name: "Book meeting" })
          .first()
          .press("Enter");
        await noteToggle(parent).press("Enter");
        await checkLayout(parent, "meeting-agenda", noteToggle(parent));
        const reminder = parent.waitForEvent("download");
        await meetingsPanel(parent)
          .getByRole("button", { name: "Download meeting reminder" })
          .press("Enter");
        const { readFile } = await import("node:fs/promises");
        const contents = await readFile(await (await reminder).path(), "utf8");
        assert.match(contents, /SUMMARY:Scheduled meeting/);
        assert.doesNotMatch(contents, /comm-|Communication workshop|@example/);
        const agenda = "Prepare pacing questions " + mode + " " + visit;
        await parent.getByLabel("Agenda item").fill(agenda);
        await parent
          .getByRole("button", { name: "Share agenda item" })
          .press("Enter");
        await meetingsPanel(parent)
          .getByText(agenda, { exact: true })
          .waitFor({ state: "attached" });
        const instructor = await open(teacher, "instructor-calendar", 1366);
        await expandRoom(instructor);
        await noteToggle(instructor).press("Enter");
        await meetingsPanel(instructor)
          .getByText(agenda, { exact: true })
          .waitFor();
        const work = "Review the practice plan " + mode + " " + visit;
        const form = meetingsPanel(instructor)
          .locator("form")
          .filter({ hasText: "Responsible person" });
        await form.getByLabel("Next action").fill(work);
        await form.getByLabel("Responsible person").selectOption("family");
        const [year, month, day] = dates[1].split("-");
        await form
          .getByPlaceholder("MM/DD/YYYY")
          .fill(month + "/" + day + "/" + year);
        await form
          .getByRole("button", { name: "Propose action" })
          .press("Enter");
        await meetingsPanel(instructor)
          .getByText(work, { exact: true })
          .waitFor({ state: "attached" });
        await parent.reload();
        await expandRoom(parent);
        await noteToggle(parent).press("Enter");
        await parent
          .getByRole("button", { name: "Accept action" })
          .press("Enter");
        await meetingsPanel(parent)
          .locator("button")
          .filter({ hasText: "Mark complete" })
          .waitFor({ state: "attached" });
        await noteToggle(parent).press("Enter");
        await meetingsPanel(parent)
          .getByRole("button", { name: "Mark complete" })
          .press("Enter");
        await meetingsPanel(parent)
          .locator("p")
          .filter({ hasText: work })
          .filter({ hasText: /· complete$/ })
          .waitFor({ state: "attached" });
        assert.equal(
          (await slot(teacher, first.id)).actions[0].state,
          "complete",
        );
        await meetingsPanel(parent)
          .getByRole("button", { name: /^Move to / })
          .press("Enter");
        await meetingsPanel(parent)
          .locator("time")
          .nth(1)
          .locator("..")
          .getByRole("button", { name: "Cancel booking" })
          .waitFor();
        assert.equal((await slot(teacher, first.id)).booked, false);
        assert.equal(
          (await slot(teacher, second.id)).actions[0].state,
          "complete",
        );
        await parent.reload();
        await expandRoom(parent);
        await noteToggle(parent).press("Enter");
        await meetingsPanel(parent)
          .getByText(agenda, { exact: true })
          .waitFor();
        await meetingsPanel(parent)
          .getByRole("button", { name: "Cancel booking" })
          .press("Enter");
        await noteToggle(parent).waitFor({ state: "detached" });
        await instructor.reload();
        await expandRoom(instructor);
        assert.equal(await noteToggle(instructor).count(), 0);
        const panel = meetingsPanel(instructor);
        await checkLayout(
          instructor,
          "meeting-offer",
          panel.getByLabel(/Student office hours instead/),
        );
        const location = "Learning room " + mode + " " + visit;
        await panel
          .getByPlaceholder("MM/DD/YYYY h:mm AM/PM")
          .fill(dates[1] + "T12:00");
        await panel.getByLabel(/Meeting place shared/).fill(location);
        await panel.getByLabel(/Student office hours instead/).check();
        await panel
          .getByRole("button", { name: "Offer meeting" })
          .press("Enter");
        const offeredSlot = panel
          .locator("time")
          .locator("..")
          .filter({ hasText: location });
        await offeredSlot.waitFor();
        const created = (await meetings(learner)).offices
          .find((o) => o.id === room.id)
          .slots.find((o) => o.location === location);
        assert.ok(created.office);
        assert.equal(await slot(guardian, created.id), undefined);
        await offeredSlot
          .getByRole("button", { name: "Withdraw time" })
          .press("Enter");
        await offeredSlot.waitFor({ state: "detached" });
        assert.equal(await slot(learner, created.id), undefined);
        await instructor.context().close();
        // Advance just the two fictional prompts into the previous week.
        // Preserve the cross-layout preferences, exam, checklist and outbox.
        if (visit === 0) {
          const local = stored();
          local.prompt.week = local.achievement.week = "2001-01-07";
          values.set(key, JSON.stringify(local));
        }
        await parent.context().close();
        assert.deepEqual(errors, []);
      }
    } finally {
      await browser.close();
    }
  }
  const change = (scope) =>
    call(learner, consent, {
      action: "sharing",
      kind: "parent",
      scope,
      enabled: false,
      requesterId: a,
    });
  const pause = gate(a, b);
  const delayed = board(guardian, undefined, 403);
  let draft;
  const ledger = storagePrefix + "commercial:v1:account:" + a;
  const before = values.get(ledger);
  try {
    for (let i = 0; i < 300 && !pause.heldAt; i++) await delay(10);
    assert.ok(pause.heldAt);
    draft = call(guardian, "/api/assistant", {
      kind: "family", subject: b, confirmed: true, requestId: crypto.randomUUID(),
    }, 403);
    for (let i = 0; i < 300 && !pause.modelAt; i++) await delay(10);
    assert.ok(pause.modelAt);
    assert.ok(Object.hasOwn(pause.facts, "recordedTests"));
    await change("scores");
  } finally {
    pause.release();
  }
  assert.doesNotMatch(JSON.stringify(await draft), /draft|Review the supplied|score/i);
  assert.equal(values.get(ledger), before);
  assert.doesNotMatch(JSON.stringify(await delayed), /messages|score/);
  const updated = url.replace(
    encodeURIComponent(grant.updatedAt),
    encodeURIComponent((await getGrant()).updatedAt),
  );
  assert.doesNotMatch(
    JSON.stringify((await call(guardian, updated)).messages),
    /score/i,
  );
  assert.doesNotMatch(
    (await call(guardian, updated + "&summary=1")).summary,
    /score/i,
  );
  if (process.env.SAT_BROWSER_TESTS === "1") {
    assert.ok(
      (await call(guardian, updated)).messages.some((m) =>
        m.includes("check my work"),
      ),
    );
    await change("activity");
    const latest = url.replace(
      encodeURIComponent(grant.updatedAt),
      encodeURIComponent((await getGrant()).updatedAt),
    );
    const refreshed = await call(guardian, latest);
    assert.ok(!refreshed.messages.some((m) => m.includes("check my work")));
    assert.ok(refreshed.exam && refreshed.prefs.exam === refreshed.exam.id);
  }
  const opening = await slot(guardian, first.id);
  const atBooking = gate(a, b);
  const booking = meetings(
    guardian,
    { action: "book", id: first.id, revision: opening.revision },
    403,
  );
  try {
    for (let i = 0; i < 300 && !atBooking.heldAt; i++) await delay(10);
    assert.ok(atBooking.heldAt);
    await change("calendar");
  } finally {
    atBooking.release();
  }
  assert.doesNotMatch(JSON.stringify(await booking), /offices|participant/);
  assert.equal((await slot(teacher, first.id)).booked, false);
  await meetings(guardian, undefined, 403);
  await board(learner, undefined, 403);
  values.delete(registry);
  await checkAssistance({ call, accounts, cookieJars, base, gate, values, storagePrefix, teacher, learner, peer });
  console.log(
    "Phase 5 communication verified: private office queue, meeting actions, guardian outbox, delayed revocation and exam correction.",
  );
}
