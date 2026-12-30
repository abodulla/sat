import assert from "node:assert/strict";
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { approveFixtureCenter } from "./test-center-review.mjs";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

export async function verifyOverviews({
  request,
  registerAccount,
  base,
  cookieJars,
  adminId,
  capturePages = false,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  const folder = process.env.SAT_TEST_ARTIFACT_DIR;
  if (folder) await mkdir(folder, { recursive: true });
  const ids = { admin: adminId };
  const call = (
    user,
    path,
    body,
    status = 200,
    method = body ? "POST" : "GET",
  ) =>
    request(path, { user, method, body, status, expectedAccountId: ids[user] });
  const email = (user) => "overview-" + user + "@example.test";
  for (const [user, name] of Object.entries({
    student: "Jordan Rivera",
    instructor: "Alex Morgan",
    parent: "Sam Rivera",
    center: "Riverbank Learning Center",
    sibling: "A learner with a particularly long name for the picker",
  })) {
    const account = await registerAccount(user, {
      name,
      email: email(user),
      password: "overview-fixture-only",
      role: ["instructor", "sibling"].includes(user) ? "student" : user,
      preferredExam: "sat",
    });
    ids[user] = account.user.id;
    if (user === "instructor")
      await call("admin", "/api/admin/users", {
        email: email(user),
        role: user,
        reason: "Isolated dashboard test",
      });
    if (user === "center") await approveFixtureCenter(request, user, ids[user]);
  }
  const openSession = async (browser, role) => {
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: 1440, height: 960 },
      timezoneId: "UTC",
      reducedMotion: "reduce",
      hasTouch: true,
    });
    await context.addCookies([
      {
        name: "sat_session_next",
        value: cookieJars.get(role).split("=")[1],
        url: base,
      },
    ]);
    return context;
  };
  const empty = await chromium.launch();
  try {
    for (const [role, title] of Object.entries({
      instructor: "Set up your first SAT classroom",
      center: "Set up your teaching team",
      parent: "No approved learner connections yet",
      student: "No score yet",
    })) {
      const context = await openSession(empty, role);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      await page.goto("/?view=dashboard");
      if (role === "student") {
        // Include the decorative backgrounds and empty-state artwork that
        // might not occur in the populated fixtures below.
        const scenes = (await readdir("public/overview")).filter((file) =>
          file.endsWith(".svg"),
        );
        assert.ok(scenes.length >= 22);
        await page.evaluate(
          (paths) =>
            Promise.all(
              paths.map(async (path) => {
                const image = new Image();
                image.src = path;
                await image.decode();
                if (!image.naturalWidth || !image.naturalHeight)
                  throw new Error("Empty illustration " + path);
              }),
            ),
          [
            ...scenes.map((file) => "/overview/" + file),
            "/workspace-art/student-light.svg",
            "/workspace-art/student-dark.svg",
          ],
        );
        console.log("PASS overview illustrations", scenes.length + 2);
      }
      for (const mode of availableWorkspaceModes.toReversed()) {
        if (role === "student") await switchStudentWorkspace(page, mode);
        else if (dynamicWorkspaceEnabled) await page.locator("#role-mode-choice").selectOption(mode);
        await page
          .locator('[data-workspace-variant="' + mode + '"] .ov-body')
          .getByText(title, { exact: true })
          .first()
          .waitFor();
        assert.equal(await page.locator(".ov-helper details").count(), 0);
      }
      if (capturePages && folder)
        await page.screenshot({ path: join(folder, role + "-empty.jpg"), animations: "disabled" });
      await context.close();
      console.log("Checked empty overview", role);
    }
  } finally {
    await empty.close();
  }
  const now = Date.now(),
    day = new Date(now).toISOString().slice(0, 10);
  const { data } = await call("student", "/api/workspace");
  // Irregular intervals, a decline and a recovery exercise the chart without
  // manufacturing any practice history in a real account.
  const tests = [
    [30, 530, 590],
    [23, 550, 630],
    [16, 550, 620],
    [8, 580, 630],
    [2, 590, 650],
    [1, 620, 670],
  ].map(([days, rw, math]) => ({
    id: randomUUID(),
    date: new Date(now - days * 86400000).toISOString().slice(0, 10),
    rw,
    math,
    mistakes: {
      "Craft & Structure": 2,
      "Information & Ideas": 1,
      "Standard English Conventions": 0,
      "Expression of Ideas": 1,
    },
    source: "Recorded practice",
    notes: "",
  }));
  await call(
    "student",
    "/api/workspace",
    {
      data: {
        ...data,
        target: 1420,
        tests,
        tasks: [
          {
            id: randomUUID(),
            title: "Review evidence in passages",
            category: "Craft & Structure",
            createdAt: new Date(now - 3000).toISOString(),
            done: false,
            estimatedMinutes: 15,
            scheduledFor: day,
          },
          ...[
            ["Solve linear equations", "Algebra"],
            ["Review punctuation", "Standard English Conventions"],
          ].map(([title, category], i) => ({
            id: randomUUID(),
            title,
            category,
            createdAt: new Date(now - 2000 + i * 1000).toISOString(),
            done: true,
            scheduledFor: day,
          })),
        ],
      },
    },
    200,
    "PUT",
  );
  const consent = "/api/consent-links";
  for (const user of ["sibling", "student"]) {
    await call("parent", consent, {
      kind: "parent",
      action: "request",
      email: email(user),
    });
    await call(user, consent, {
      kind: "parent",
      action: "approve",
      requesterId: ids.parent,
      permissions: {
        activity: true,
        calendar: true,
        attendance: false,
        assignments: user === "student",
        scores: user === "student",
      },
    });
  }
  await call("center", consent, {
    kind: "center",
    action: "request",
    email: email("instructor"),
  });
  await call("instructor", consent, {
    kind: "center",
    action: "approve",
    requesterId: ids.center,
  });
  const branches = [],
    venues = [];
  let classroom;
  for (const location of ["North", "West", "East"]) {
    const id = randomUUID();
    branches.push(id);
    await call("center", "/api/center/rooms", {
      action: "addBranch",
      id,
      name: location + " campus",
      location,
    });
    const venue = randomUUID();
    venues.push(venue);
    await call("center", "/api/center/rooms", {
      action: "add",
      id: venue,
      name: location + " hall",
      location,
      capacity: 24,
      accessible: true,
      equipment: "Board",
    });
  }
  const lessons = ["Algebra workshop", "Reading and Writing", "Advanced Math"];
  const starts = [];
  for (const [i, name] of lessons.entries()) {
    const { proposal } = await call(
      "center",
      "/api/center/classrooms",
      {
        action: "propose",
        name,
        instructorId: ids.instructor,
        idempotencyKey: randomUUID(),
      },
      201,
    );
    await call("instructor", "/api/center/instructor-proposals", {
      action: "approve",
      proposalId: proposal.id,
    });
    await call("center", "/api/center/rooms", {
      action: "place",
      id: proposal.id,
      branchId: branches[i],
    });
    const path = "/api/center/classrooms/" + proposal.id;
    if (i === 0) {
      classroom = proposal.id;
      const { code } = (await call("center", path)).classroom;
      await call("student", "/api/classrooms", {
        action: "join",
        code,
        centerConsent: { centerId: ids.center, version: 1 },
      });
      await call("center", path, {
        action: "enrollment",
        decision: "approve",
        studentId: ids.student,
        expectedRevision: (await call("center", path)).classroom.revision,
      });
    }
    // Exercise bookings across hourly cells and leave a half-hour of
    // headroom if the rolling timetable advances during the browser run.
    const start =
      (Math.floor(now / 1800000) + 1) * 1800000 + 35 * 60000 + i * 3600000;
    starts.push(start);
    await call("center", path, {
      action: "event",
      eventAction: "create",
      kind: "lesson",
      title: name,
      description: "Skills and strategy",
      startsAt: new Date(start).toISOString(),
      endsAt: new Date(start + 2700000).toISOString(),
      expectedRevision: (await call("center", path)).classroom.revision,
    });
    const [event] = (await call("center", path)).classroom.events;
    await call("center", "/api/center/rooms", {
      action: "link",
      classId: proposal.id,
      eventId: event.id,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      roomId: venues[i],
    });
  }
  const roomPath = "/api/classrooms/" + classroom;
  const { id: assignmentId } = await call(
    "instructor",
    roomPath + "/assignments",
    {
      title: "Linear equations checkpoint",
      description: "Skills review",
      kind: "quiz",
      section: "math",
      difficulty: "all",
      count: 3,
      durationMinutes: 25,
      materialsDeclaration: "original",
      customQuestions: [],
      bankQuestionIds: [],
    },
    201,
  );
  const attempt = await call("student", roomPath + "/attempt", {
    action: "start",
    assignmentId,
  });
  await call("student", roomPath + "/attempt", {
    action: "submit",
    assignmentId,
    answers: attempt.questions.map((q) => ({ id: q.id, answer: 0 })),
  });
  await call(
    "instructor",
    roomPath + "/assignments",
    {
      title: "Algebra practice",
      description: "Review linear equations",
      kind: "quiz",
      section: "math",
      difficulty: "all",
      count: 3,
      durationMinutes: 15,
      materialsDeclaration: "original",
      customQuestions: [],
      bankQuestionIds: [],
    },
    201,
  );
  const review = await call("instructor", "/api/dashboard/instructor-review");
  assert.equal(review.awaitingFeedback, 1);
  assert.ok(!JSON.stringify(review).includes(ids.student));
  const catalog = "/api/admin/content-governance?view=review&summary=1";
  assert.deepEqual(Object.keys(await call("admin", catalog)), ["pending"]);
  await call("parent", catalog, undefined, 403);
  await call("parent", "/api/dashboard/instructor-review", undefined, 403);
  if (capturePages) {
    const { verifyPages } = await import("./test-ai-pages.mjs");
    return verifyPages(openSession, folder);
  }
  const additional = [];
  const checks = [],
    failures = [];
  const browser = await chromium.launch();
  try {
    for (const role of ["student", "instructor", "parent", "center", "admin"]) {
      const context = await openSession(browser, role);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.on("pageerror", (e) => failures.push(role + " " + e.message));
      try {
        const button = (name) =>
          page.getByRole("button", { name, exact: true });
        const gotoDashboard = async () => {
          await page.goto("/?view=dashboard");
          await ready();
        };
        const root = page.locator(".role-layout.role-" + role);
        const ready = async () => {
          await root.locator(".ov-layout").waitFor();
          await root
            .locator(
              {
                student: ".hybrid-task-row",
                instructor: ".teaching-next",
                parent: "#family-child-selection",
                center: ".ov-card[aria-pressed]",
                admin: ".ov-banner .btn.primary",
              }[role],
            )
            .first()
            .waitFor();
          if (role === "parent")
            await page
              .locator("#family-child-selection")
              .selectOption(ids.student);
          await page.evaluate(() => document.fonts.ready);
        };
        await page.goto("/?view=dashboard");
        await ready();
        for (const mode of availableWorkspaceModes.toReversed()) {
          await page.setViewportSize({ width: 1440, height: 960 });
          if (role === "student") await switchStudentWorkspace(page, mode);
          else if (dynamicWorkspaceEnabled) await page.locator("#role-mode-choice").selectOption(mode);
          const variant = page.locator(
            '[data-workspace-variant="' + mode + '"]',
          );
          await variant.waitFor();
          await page.reload();
          await variant.waitFor();
          await ready();
          assert.equal(
            await page.locator(".ov-helper").count(),
            mode === "ai" ? 1 : 0,
          );
          if (role === "student") {
            const score = await page.locator(".study-score-total").innerText();
            assert.match(score, /1,290/);
            assert.match(score, /50 pts/);
            assert.match(score, /1,420/);
            assert.match(
              await page.locator(".study-trend").getAttribute("aria-label"),
              /1120.*1180.*1170.*1210.*1240.*1290/,
            );
            assert.equal(
              await page.locator(".study-slope").isVisible(),
              mode === "dynamic",
            );
            assert.equal(
              await page.locator(".study-goal").isVisible(),
              mode === "ai",
            );
            await page
              .locator(".student-assignment-list")
              .getByText("Algebra practice")
              .waitFor();
          }
          // Reflow equivalent of a 1440 × 960 desktop at 200% browser zoom.
          // Unlike pinch zoom this also crosses the navigation breakpoint.
          await page.setViewportSize({ width: 720, height: 480 });
          await page.locator("#workspace-mobile-toggle").waitFor();
          assert.ok(
            await page
              .locator("#workspace-main-content")
              .evaluate(
                (main) =>
                  document.documentElement.scrollWidth <= innerWidth + 1 &&
                  main.scrollWidth <= main.clientWidth + 2,
              ),
            role + " " + mode + " double-size reflow",
          );
          await page.setViewportSize({ width: 1440, height: 960 });
          if (role === "instructor") {
            await button("Review class").click();
            await page.locator('[data-page="classrooms"]').waitFor();
            await page
              .getByRole("cell", { name: "Linear equations checkpoint" })
              .first()
              .waitFor();
            await gotoDashboard();
            for (const status of [503, 403]) {
              await page.route(
                "**/api/dashboard/instructor-review",
                (r) =>
                  r.fulfill({ status, json: { error: "Temporary failure" } }),
                { times: 1 },
              );
              await page.locator(".teaching-banner-quiet").click();
              if (status === 503) {
                await page
                  .getByRole("alert")
                  .filter({ hasText: "Classroom overview unavailable" })
                  .waitFor();
                assert.equal(
                  await page
                    .locator(".teaching-next, .instructor-feedback-rows")
                    .count(),
                  0,
                );
                await button("Retry").click();
                await button("Review class").waitFor();
              } else {
                await page
                  .getByText(/Feedback summary unavailable/)
                  .first()
                  .waitFor();
                assert.ok(await button("Open class").first().isVisible());
                assert.equal(
                  await page.locator(".instructor-feedback-clear").count(),
                  0,
                );
              }
            }
            await gotoDashboard();
          }
          if (role === "admin") {
            const trend = page.getByLabel("Sign-in period");
            await trend.selectOption("30");
            await page.locator('figure[aria-label*="30 days"]').waitFor();
            await trend.selectOption("7");
            await page.route(
              "**/api/admin/overview",
              (r) =>
                r.fulfill({
                  status: 503,
                  json: { error: "Temporary failure" },
                }),
              { times: 1 },
            );
            await page
              .locator(".ov-banner")
              .getByRole("button", { name: "Refresh" })
              .click();
            await page
              .getByText("Administration overview unavailable")
              .waitFor();
            assert.equal(await page.getByLabel("Review queues").count(), 0);
            assert.equal(await page.locator(".ov-helper details").count(), 0);
            await page
              .locator(".ov-banner")
              .getByRole("button", { name: "Refresh" })
              .click();
            await ready();
          }
          if (role === "center") {
            const select = page.getByLabel("Filter by branch");
            const hdr = (id) =>
              ["North hall", "West hall", "East hall"][branches.indexOf(id)];
            const timetable = page.getByRole("region", {
              name: "Room availability by hour",
            });
            await timetable
              .getByText("North hall", { exact: false })
              .first()
              .waitFor();
            const verifyBookings = async (indices) => {
              const rows = await timetable
                .locator("tbody tr")
                .evaluateAll((rows) =>
                  rows.map((row) => ({
                    at: Date.parse(row.querySelector("th time").dateTime),
                    cells: [...row.querySelectorAll("td")].map((cell) => ({
                      labels: [...cell.querySelectorAll("div")].map((item) =>
                        item.firstChild.textContent.trim(),
                      ),
                      continuation:
                        cell
                          .querySelector("small")
                          ?.textContent.startsWith("Continues until ") ?? false,
                      available: !!cell.querySelector("button"),
                    })),
                  })),
                );
              assert.equal(rows.length, 4);
              for (const { at, cells } of rows) {
                assert.deepEqual(
                  cells,
                  indices.map((i) => {
                    const occupied =
                      starts[i] < at + 3600000 && starts[i] + 2700000 > at;
                    return {
                      labels: occupied ? [lessons[i]] : [],
                      continuation: occupied && starts[i] < at,
                      available: !occupied,
                    };
                  }),
                );
              }
              assert.equal(
                await timetable
                  .locator("td div:not([data-continuation])")
                  .count(),
                indices.length,
              );
            };
            await verifyBookings([0, 1, 2]);
            for (const branch of branches) {
              await select.selectOption(branch);
              await timetable
                .getByRole("columnheader", { name: hdr(branch) })
                .waitFor();
              await verifyBookings([branches.indexOf(branch)]);
              assert.equal(
                await page.locator('.ov-card[aria-pressed="true"]').count(),
                1,
              );
            }
            await select.selectOption(branches[1]);
            await page.reload();
            await ready();
            assert.equal(await select.inputValue(), branches[1]);
            const roomChecks = page
              .locator(".ov-body")
              .getByRole("button", { name: "Check rooms", exact: true });
            await roomChecks.click();
            const location = page.getByRole("textbox", {
              name: "Location",
              exact: true,
            });
            await location.waitFor();
            assert.equal(await location.inputValue(), "West");
            await gotoDashboard();
            assert.equal(await select.inputValue(), branches[1]);
            await select.selectOption("");
            await timetable
              .getByRole("button", { name: /Available · Check East hall/ })
              .first()
              .click();
            await location.waitFor();
            assert.equal(await location.inputValue(), "East");
            await gotoDashboard();
            assert.equal(
              (await call("center", "/api/center/rooms")).bookings.length,
              3,
            );
          }
          if (role === "parent") {
            const select = page.locator("#family-child-selection");
            assert.equal(
              await select.locator("option:checked").innerText(),
              "Jordan Rivera",
            );
            if (mode === "ai")
              await page.locator("#overview-question").fill("private question");
            await select.selectOption(ids.sibling);
            if (mode === "ai")
              assert.equal(
                await page.locator("#overview-question").inputValue(),
                "",
              );
            await page.setViewportSize({ width: 320, height: 844 });
            assert.ok(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
            );
            await page.reload();
            await select.waitFor();
            assert.equal(await select.inputValue(), ids.sibling);
            await page.setViewportSize({ width: 1440, height: 960 });
            await page
              .getByText("Test scores are private.", { exact: false })
              .first()
              .waitFor();
            assert.ok(
              !(await page.locator(".ov-layout").innerText())
                .replaceAll(",", "")
                .includes("1290"),
            );
            // Hold the old score breakdown while the learner withdraws the score grant.
            const held = Promise.withResolvers(),
              release = Promise.withResolvers();
            await page.route(
              "**/api/family-results?*",
              async (route) => {
                const response = await route.fetch();
                held.resolve(response.status());
                await release.promise;
                await route.fulfill({ response }).catch(() => {});
              },
              { times: 1 },
            );
            const scores = (enabled) =>
              call("student", consent, {
                kind: "parent",
                action: "sharing",
                scope: "scores",
                enabled,
                requesterId: ids.parent,
              });
            await select.selectOption(ids.student);
            try {
              await page.locator(".family-total").waitFor();
              assert.equal(
                await Promise.race([held.promise, page.waitForTimeout(6000)]),
                200,
              );
              await scores(false);
              await page
                .getByText(/Test scores are private/)
                .first()
                .waitFor();
            } finally {
              release.resolve();
            }
            assert.equal(await page.locator(".family-subject").count(), 0);
            assert.ok(
              !(await page.locator(".ov-layout").innerText())
                .replaceAll(",", "")
                .includes("1290"),
            );
            // A server-issued deadline must also remove the selected score
            // and its assistant context without requiring a page reload.
            if (mode === "ai") {
              await call("student", consent, {
                kind: "parent",
                action: "sharing",
                scope: "scores",
                enabled: true,
                requesterId: ids.parent,
                expiresAt: Date.now() + 6000,
              });
              await page.locator(".family-total").waitFor();
              await page
                .locator("#overview-question")
                .fill("Discuss this score");
              await page
                .getByText(/Test scores are private/)
                .first()
                .waitFor();
              assert.equal(
                await page.locator("#overview-question").inputValue(),
                "",
              );
              assert.equal(await page.locator(".family-subject").count(), 0);
            }
            await scores(true);
            await page.locator(".family-total").waitFor();
            await page.locator(".family-subject").first().waitFor();
            await page
              .locator('.family-subject [role="meter"]')
              .first()
              .waitFor();
          }
          for (const theme of mode === "ai"
            ? ["dark", "light"]
            : ["light", "dark"]) {
            if ((await root.getAttribute("data-workspace-theme")) !== theme)
              await page.locator(".workspace-theme-toggle").click();
            await page
              .locator('[data-workspace-theme="' + theme + '"]')
              .first()
              .waitFor();
            for (const width of [1440, 1920, 1280, 1024, 820, 390, 320]) {
              const key = [role, mode, theme, width].join("-");
              await page.setViewportSize({
                width,
                height: width === 1440 ? 960 : 844,
              });
              await page.mouse.move(width - 5, 5);
              await page.evaluate(() =>
                window.scrollTo({ top: 0, behavior: "instant" }),
              );
              await page.waitForTimeout(120);
              const issues = await page.evaluate(() => {
                const main = document.querySelector("#workspace-main-content");
                const errors = [];
                if (
                  innerWidth >= 781 &&
                  document.querySelector('[data-workspace-variant="ai"]')
                ) {
                  const role = document.querySelector(
                    ".hybrid-workspace-card__details small",
                  );
                  if (
                    !role ||
                    role.clientWidth < 30 ||
                    role.clientHeight < 10 ||
                    role.scrollWidth > role.clientWidth + 1 ||
                    role.scrollHeight > role.clientHeight + 1
                  )
                    errors.push("Hidden or clipped AI workspace role");
                }
                if (
                  document.documentElement.scrollWidth > innerWidth + 1 ||
                  main.scrollWidth > main.clientWidth + 2
                )
                  errors.push("overflow");
                for (const el of document.querySelectorAll(".ov-layout img"))
                  if (el.complete && !el.naturalWidth) errors.push(el.src);
                for (const el of document.querySelectorAll(
                  ".ov-layout button,.ov-layout select,.ov-layout summary",
                )) {
                  const { width, height } = el.getBoundingClientRect();
                  if (
                    !width ||
                    !height ||
                    (el.closest("details:not([open])") &&
                      el.tagName !== "SUMMARY")
                  )
                    continue;
                  if (width < 24 || height < 24)
                    errors.push(
                      "Small target: " + el.textContent.trim().slice(0, 30),
                    );
                  if (
                    el.scrollWidth > el.clientWidth + 3 &&
                    el.tagName === "BUTTON"
                  )
                    errors.push(
                      "Clipped button: " + el.textContent.trim().slice(0, 30),
                    );
                }
                if (
                  document
                    .querySelector(".ov-layout")
                    .getAnimations({ subtree: true })
                    .some((a) => a.animationName?.startsWith("overview-"))
                )
                  errors.push("Motion while reduced");
                return errors;
              });
              ([320, 390, 820, 1440].includes(width)
                ? checks
                : additional
              ).push({ key, issues });
              if (issues.length) failures.push(key + " " + issues);
              if (folder)
                await page.screenshot({
                  path: join(folder, key + "-viewport.png"),
                  animations: "disabled",
                });
              if (folder && [1440, 390].includes(width))
                await page.screenshot({
                  path: join(folder, key + ".png"),
                  fullPage: true,
                  animations: "disabled",
                });
              // Reproduce the reference frame sizes in addition to the responsive matrix.
              if (
                role !== "student" &&
                width === 1440 &&
                theme === (mode === "ai" ? "dark" : "light")
              ) {
                const [frameWidth, height] = {
                  instructor: [1122, 701],
                  center: [1024, 768],
                  parent: [1086, 724],
                  admin: [1024, 768],
                }[role];
                await page.setViewportSize({ width: frameWidth, height });
                await page.waitForTimeout(150);
                assert.ok(
                  await page.evaluate(
                    () =>
                      document.documentElement.scrollWidth <= innerWidth + 1,
                  ),
                );
                assert.equal(
                  await page.locator("#overview-assistant").isVisible(),
                  mode === "ai",
                );
                if (folder)
                  await page.screenshot({
                    path: join(folder, role + "-" + mode + "-reference.png"),
                    animations: "disabled",
                  });
              }

              if (mode === "ai" && width === 320) {
                const toggle = page.locator(".ov-toggle");
                await toggle.tap();
                await page.locator("#overview-assistant:focus").waitFor();
                await page.locator(".ov-prompts button").first().click();
                await page.locator(".ov-answer p").first().waitFor();
                await page.keyboard.press("Escape");
                await page.locator(".ov-toggle:focus").waitFor();
              }
            }
          }
          await page.setViewportSize({ width: 1440, height: 960 });
          if (mode === "ai") {
            const question = page.locator("#overview-question");
            if (role === "student") {
              await question.fill("How can I plan my week?");
              await page.reload();
              await ready();
              await button("Send to AI Study Tutor").waitFor();
              assert.equal(
                await question.inputValue(),
                "How can I plan my week?",
              );
              const response = page.waitForResponse(
                (r) => new URL(r.url()).pathname === "/api/tutor",
              );
              await question.fill("How can I plan my week?");
              await button("Send to AI Study Tutor").click();
              assert.equal((await (await response).json()).mode, "guided");
              await page
                .getByText("Guided response · Live AI unavailable")
                .waitFor();
            } else {
              const suggestions = page.getByRole("button", {
                name: "Suggested questions",
              });
              assert.equal(
                await suggestions.getAttribute("aria-expanded"),
                "true",
              );
              await suggestions.press("Enter");
              await page.locator(".ov-prompts").waitFor({ state: "hidden" });
              await suggestions.press("Enter");
              await page.locator(".ov-prompts button").first().waitFor();
              if (role === "admin") {
                await button("Find unassigned cases").click();
                await button("Review unassigned cases").click();
                await page
                  .getByRole("group", { name: "Show queue" })
                  .getByRole("button", { name: "Unassigned", pressed: true })
                  .waitFor();
              }
              await suggestions.click();
              assert.equal(
                await suggestions.getAttribute("aria-expanded"),
                "false",
              );
              if (role !== "instructor") {
                const draft = page.locator(".ov-helper details");
                await draft.locator("summary").click();
                const requests = [];
                page.on("request", (r) => {
                  if (new URL(r.url()).pathname === "/api/assistant")
                    requests.push(r);
                });
                await draft
                  .getByRole("button", { name: "Confirm and generate" })
                  .click();
                await draft.getByText(/AI drafts are unavailable/).waitFor();
                assert.equal(requests.length, 1);
                assert.equal(await draft.locator("textarea").count(), 0);
              }
              if (role === "center") {
                const unsent = "Which room can I use?";
                await question.fill(unsent);
                await page.waitForResponse(
                  (r) =>
                    new URL(r.url()).pathname === "/api/center/rooms" && r.ok(),
                  { timeout: 26000 },
                );
                await page.waitForTimeout(250);
                assert.equal(await question.inputValue(), unsent);
                if (dynamicWorkspaceEnabled) {
                  await page.locator("#role-mode-choice").selectOption("dynamic");
                  await page
                    .locator(".role-layout[data-workspace-variant=dynamic]")
                    .waitFor();
                  await page.locator("#role-mode-choice").selectOption("ai");
                } else {
                  assert.equal(await page.locator("#role-mode-choice").count(), 0);
                }
                assert.equal(await question.inputValue(), unsent);
              }
              await question.fill("What can I do?");
              await button("Find guidance").click();
              await page.locator(".ov-answer p").first().waitFor();
            }
          }
          if (role === "student") {
            const before = (await call("student", "/api/workspace")).data.tasks[0].done;
            let saves = 0;
            const record = (r) => {
              if (
                new URL(r.url()).pathname === "/api/workspace" &&
                r.method() === "PUT"
              )
                saves++;
            };
            page.on("request", record);
            const changed = page.waitForResponse(
              (r) =>
                new URL(r.url()).pathname === "/api/workspace" &&
                r.request().method() === "PUT" &&
                r.ok(),
            );
            await page.locator(".hybrid-task-row input").first().click();
            await changed;
            page.off("request", record);
            assert.equal(saves, 1);
            assert.equal(
              (await call("student", "/api/workspace")).data.tasks[0].done,
              !before,
            );
          } else {
            const [selector, destination] = {
              parent: [".family-banner .btn.primary", "parent-progress"],
              center: [".ov-banner .btn.primary", "center-calendar"],
              instructor: [".teaching-next .btn.primary", "classrooms"],
              admin: [
                '[aria-label="Review queues"] article:first-child button:last-child',
                "admin-approvals",
              ],
            }[role];
            await page.locator(selector).click();
            await page.locator('[data-page="' + destination + '"]').waitFor();
            assert.equal(await page.locator(".ov-layout").count(), 0);
            await gotoDashboard();
          }
          const notifications = button("Open notifications");
          if (["student", "parent", "center"].includes(role)) {
            await page.setViewportSize({ width: 390, height: 844 });
            await notifications.press("Enter");
            await page.locator('[data-page="' + role + '-notifications"]').waitFor();
            await page.locator("#workspace-main-content :is(h1,h2,h3)").first().waitFor();
            await page.setViewportSize({ width: 1440, height: 960 });
            await gotoDashboard();
          } else {
            assert.equal(await notifications.count(), 0);
          }
          console.log("Checked", role, mode);
        }
        if (role === "parent") {
          await call("student", consent, {
            kind: "parent",
            action: "revoke",
            requesterId: ids.parent,
          });
          await page
            .getByText(/previous connection is no longer available/)
            .waitFor();
          assert.equal(
            await page.locator("#family-child-selection").inputValue(),
            "",
          );
          assert.equal(await page.locator(".ov-helper details").count(), 0);
          assert.ok(
            !(await page.locator(".ov-layout").innerText())
              .replaceAll(",", "")
              .includes("1290"),
          );
        }
        if (role === "student") {
          await page.locator(".ov-preferences summary").click();
          await button("Move SAT score up").click();
          await page
            .locator(".ov-preferences")
            .getByLabel("Quick actions", { exact: true })
            .uncheck();
          const preferences = [];
          page.on("request", (r) => {
            if (
              new URL(r.url()).pathname ===
                "/api/account/entitlements/preferences" &&
              r.method() !== "GET"
            )
              preferences.push(r);
          });
          await button("Save cards").dblclick();
          await page.getByText("Overview cards saved.").waitFor();
          assert.equal(preferences.length, 1);
          await gotoDashboard();
          await page.locator("[data-custom-order]").waitFor();
          assert.equal(await page.locator(".student-quick-actions").count(), 0);
          await page
            .getByRole("button", { name: "Review mistakes", exact: true })
            .click();
          await page.locator('[data-page="mistakes"]').waitFor();
          await gotoDashboard();
          const started = page.waitForResponse(
            (r) =>
              new URL(r.url()).pathname === "/api/workspace" &&
              r.request().method() === "PUT" &&
              r.request().postDataJSON().data.activePractice &&
              r.ok(),
          );
          await button("Start SAT diagnostic").click();
          await page
            .getByRole("heading", { name: "SAT diagnostic in progress" })
            .waitFor();
          await started;
          await gotoDashboard();
          await button("Continue diagnostic").click();
          await page
            .getByRole("heading", { name: "SAT diagnostic in progress" })
            .waitFor();
          await gotoDashboard();
          await page.keyboard.press("Control+k");
          const palette = page.getByRole("dialog", {
            name: "Quick navigation",
          });
          await palette.getByRole("searchbox").fill("Help");
          await palette
            .getByRole("button", { name: /Help & guides/ })
            .first()
            .click();
          await page.locator('[data-page="help"]').waitFor();
          await gotoDashboard();
          await button("Browse exams").click();
          await button("Browse latest SAT exams").click();
          const title = "SAT Studio Practice · Form A";
          await page
            .locator(".latest-sat-form-card")
            .filter({ hasText: title })
            .getByRole("button", { name: "Open exam" })
            .click();
          await page
            .getByRole("dialog", { name: title })
            .getByRole("button", { name: "Start Full Exam" })
            .click();
          await button("Continue to directions").click();
          await button("Continue to confirmation").click();
          await page
            .getByRole("checkbox", {
              name: /I understand that the timer starts immediately/,
            })
            .check();
          await button("Begin timed exam").click();
          await page.locator(".exam-active-header").waitFor();
          assert.equal(await page.locator(".ov-layout").count(), 0);
          assert.equal(await page.locator(".sidebar").isVisible(), false);
          await page.keyboard.press("Control+k");
          assert.equal(await page.locator(".command-overlay").count(), 0);
          console.log(
            "Checked saved cards, mistakes, diagnostic resume, search, Help and timed exam isolation",
          );
        }
      } catch (error) {
        console.error(role, error.message);
        failures.push(role + " " + error.message);
        if (folder)
          await page.screenshot({ path: join(folder, role + "-error.png") });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  if (folder)
    await writeFile(
      join(folder, "matrix.json"),
      JSON.stringify({ checks, additional, failures }, null, 2),
    );
  assert.deepEqual(failures, []);
  assert.equal(checks.length, 40 * availableWorkspaceModes.length);
  assert.equal(additional.length, 30 * availableWorkspaceModes.length);
  console.log("PASS", checks.length, "overview combinations and", additional.length, "additional checks");
}
