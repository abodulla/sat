import { availableWorkspaceModes } from "../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { approveFixtureCenter } from "./test-center-review.mjs";

const practice = "/api/practice/grade";
const mini = "/api/exams/mini";
const download = "/api/questions?view=offline&section=rw&count=5";
const workspace = "/api/workspace";
const roles = ["admin", "instructor", "center", "parent"];
const artifacts = process.env.SAT_TEST_ARTIFACT_DIR;

async function checkPreferences({ page, go, mode }) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const saved = (predicate) =>
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === workspace &&
        r.request().method() === "PUT" &&
        r.ok() &&
        predicate(r.request().postDataJSON().data.studyOptions),
    );
  await go("student-notifications");
  await page
    .getByText("Milestone reached · First Step", { exact: true })
    .waitFor();
  const panel = page
    .locator("details")
    .filter({ hasText: "Reminder preferences" });
  await panel.locator("summary").click();
  await panel.getByLabel("Study milestones").uncheck();
  await page
    .getByText("Milestone reached · First Step")
    .waitFor({ state: "hidden" });
  await panel.getByLabel("Study milestones").check();
  await panel.getByLabel("Show study and answer streaks").uncheck();
  const quietSave = saved((p) => p.quiet && p.streaks === false);
  await panel.getByLabel(/Quiet study/).check();
  await quietSave;
  await go("student-notifications");
  await page.getByText(/Quiet study is on/).waitFor();
  assert.equal(await page.getByText(/Milestone reached/).count(), 0);
  const deadline = page.getByRole("article").filter({ hasText: "Assignment: Phase three deadline" });
  await deadline.getByRole("button", { name: "Start assignment" }).waitFor();
  assert.match(await deadline.innerText(), /Due /);
  await panel.locator("summary").click();
  assert.equal(await panel.getByLabel("Show study and answer streaks").isChecked(), false);
  const back = saved((p) => !p.quiet);
  await panel.getByLabel(/Quiet study/).uncheck();
  await back;
  await page
    .getByText("Milestone reached · First Step", { exact: true })
    .waitFor();
  await go("practice");
  const audio = page.locator(".focus-audio");
  await audio.locator("summary").click();
  assert.equal(await page.evaluate(() => window.sounds.length), 0);
  await button("Play audio").click();
  await button("Stop audio").waitFor();
  await page.waitForFunction(
    () => window.sounds.filter((a) => a.state === "running").length === 1,
  );
  await audio.getByLabel("Focus volume").press("Home");
  await audio.getByLabel("Focus volume").press("ArrowRight");
  const mute = saved((p) => p.volume === 1 && p.muted);
  await audio.getByLabel("Mute").check();
  await mute;
  // A second tab must stop the original player when the exam workspace opens.
  const other = await page.context().newPage();
  await other.goto("/?view=exams");
  await page.waitForFunction(() =>
    window.sounds.every((a) => a.state === "closed"),
  );
  await other.close();
  await go("practice");
  await audio.locator("summary").click();
  assert.equal(await audio.getByLabel("Mute").isChecked(), true);
  assert.equal(await audio.getByLabel("Focus volume").inputValue(), "1");
  assert.equal(await page.evaluate(() => window.sounds.length), 0);
  console.log(
    "PASS:",
    mode,
    "saved reminder settings, milestone, quiet study and audio lifecycle",
  );
}

async function runBrowser({ browser, base, cookie, mode, theme, width }) {
  const context = await browser.newContext({
    baseURL: base,
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
    hasTouch: width <= 820,
  });
  await context.addCookies([
    { name: "sat_session_next", value: cookie.split("=")[1], url: base },
  ]);
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.sounds = [];
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        window.sounds.push(this);
      }
    };
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const go = async (id) => {
    await page.goto("/?view=" + id, { waitUntil: "domcontentloaded" });
    await page
      .locator(
        '.role-layout.role-student[data-workspace-variant="' +
          mode +
          '"][data-workspace-theme="' +
          theme +
          '"][data-page="' +
          id +
          '"]',
      )
      .waitFor();
  };
  const info = { page, go, mode, theme };
  let stage = "preferences";
  try {
    await checkPreferences(info);
    for (const [label, load] of [
      ["replay", async () => (await import("./phase3-replay.mjs")).checkReplay],
      [
        "revision",
        async () => (await import("./phase3-revision.mjs")).checkRevision,
      ],
      [
        "planner",
        async () => (await import("./phase3-planner.mjs")).checkPlanner,
      ],
      [
        "offline",
        async () => (await import("./phase3-offline.mjs")).checkOffline,
      ],
      ["exams", async () => (await import("./phase3-exams.mjs")).checkExams],
    ]) {
      stage = label;
      await (
        await load()
      )(info);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
        label + " fits " + width,
      );
      if (artifacts)
        await page.screenshot({
          path: join(
            artifacts,
            "phase3-" + mode + "-" + theme + "-" + width + "-" + label + ".png",
          ),
        });
    }
    stage = "signout";
    await page.setViewportSize({ width: 1440, height: 900 });
    await go("practice");
    await page.locator(".focus-audio summary").click();
    await page.getByRole("button", { name: "Play audio", exact: true }).click();
    await page
      .getByRole("button", { name: "Stop audio", exact: true })
      .waitFor();
    await page.evaluate(() => {
      const owner = sessionStorage.getItem("sat-practice-tab-v1");
      localStorage.setItem("sat-bank-v1:" + owner, "{}");
      localStorage.setItem(
        "sat-offline-practice-v1:" + owner,
        JSON.stringify({ owner, sets: [] }),
      );
    });
    await page
      .getByRole("button", { name: "Sign out", exact: true })
      .first()
      .click();
    await page.waitForFunction(
      () =>
        !sessionStorage.getItem("sat-practice-tab-v1") &&
        window.sounds.every((a) => a.state === "closed"),
    );
    assert.equal(
      await page.evaluate(() =>
        Object.keys(localStorage).some((k) =>
          /^sat-(bank|offline-practice)-v1:/.test(k),
        ),
      ),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: Phase 3",
      mode,
      theme,
      width,
      "including private cache cleanup and sign-out",
    );
  } catch (error) {
    console.error("Phase 3 failed at", stage, mode, theme, width, errors);
    if (artifacts)
      await page
        .screenshot({
          path: join(
            artifacts,
            "phase3-failure-" + mode + "-" + theme + ".png",
          ),
        })
        .catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

export async function testPhase3({
  request,
  registerAccount,
  base,
  cookieJars,
}) {
  assert.equal(new URL(base).hostname, "127.0.0.1");
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const register = async (user, role = "student") => {
    const email = user + "@example.test";
    const {
      user: { id },
    } = await registerAccount(user, {
      name: "Study " + user,
      email,
      password: "isolated-practice-password",
      role: role === "instructor" ? "student" : role,
      preferredExam: "sat",
    });
    if (role === "instructor")
      await request("/api/admin/users", {
        user: "admin",
        method: "POST",
        body: { email, role, reason: "Isolated practice access check" },
      });
    if (role === "center") await approveFixtureCenter(request, user, id);
    return id;
  };
  await request(mini, { status: 401 });
  for (const role of roles) {
    const user = role === "admin" ? "admin" : "phase3-" + role;
    const expectedAccountId =
      role === "admin"
        ? (await request("/api/auth/me", { user })).user.id
        : await register(user, role);
    assert.equal((await request("/api/auth/me", { user })).user.role, role);
    const actor = { user, expectedAccountId, status: 403 };
    await request(mini, actor);
    await request(
      "/api/account/learning-feature?feature=mastery.recovery",
      actor,
    );
    await request("/api/student/notifications", actor);
    await request(download, { ...actor, method: "POST" });
    await request(practice, {
      ...actor,
      method: "POST",
      body: { answers: [{ id: "studio-rw-001", answer: 0 }] },
    });
    await request("/api/exams", {
      ...actor,
      method: "POST",
      body: { action: "start", format: "mini-rw" },
    });
    const { data } = await request(workspace, { user });
    await request(workspace, {
      ...actor,
      method: "PUT",
      body: { data: { ...data, studyOptions: { quiet: true } } },
    });
  }
  console.log(
    "PASS: student-only Phase 3 operations denied for all four other roles.",
  );
  const teacher = { user: "phase3-instructor", method: "POST" };
  const room = await request("/api/classrooms", {
    ...teacher, status: 201,
    body: { action: "create", name: "Phase three reminders", description: "Isolated study fixture" },
  });
  await request(`/api/classrooms/${room.id}/assignments`, {
    ...teacher, status: 201,
    body: {
      title: "Phase three deadline", description: "Study reminders acceptance check",
      kind: "quiz", section: "math", difficulty: "all", count: 2, durationMinutes: 20,
      dueAt: new Date(Date.now() + 12 * 3600000).toISOString(),
      materialsDeclaration: "original", customQuestions: [], bankQuestionIds: [],
    },
  });
  const chromium =
    process.env.SAT_BROWSER_TESTS === "1"
      ? (await import("playwright")).chromium
      : null;
  const browser = await chromium?.launch({ headless: true });
  try {
    for (const [mode, theme, width] of [
      [availableWorkspaceModes.at(-1), "light", 1366],
      ["ai", "dark", 360],
      [availableWorkspaceModes.at(-1), "dark", 390],
      ["ai", "light", 820],
    ]) {
      const user = "phase3-" + mode + "-" + theme + "-" + width;
      const expectedAccountId = await register(user);
      const actor = { user, expectedAccountId };
      await request("/api/classrooms", {
        ...actor, method: "POST", body: { action: "join", code: room.code },
      });
      await request(`/api/classrooms/${room.id}/members`, {
        ...teacher, body: { action: "approve", studentId: expectedAccountId },
      });
      const put = (url, body) =>
        request(url, { ...actor, method: "PUT", body });
      const path = "/api/account/workspace-experience";
      const prior = (await request(path, actor)).workspaceExperience;
      if (prior !== mode)
        await put(path, {
          workspaceExperience: mode,
          expectedWorkspaceExperience: prior,
        });
      const display = "/api/account/display?role=student";
      const old = (await request(display, actor)).theme;
      if (old !== theme)
        await put(display, { expected: { theme: old }, patch: { theme } });
      assert.deepEqual((await request(mini, actor)).previews, []);
      const sessionId = crypto.randomUUID();
      const answers = ["studio-rw-001", "studio-rw-007", "studio-rw-012"].map(
        (id) => ({ id, answer: -1 }),
      );
      const grade = await request(practice, {
        ...actor,
        method: "POST",
        body: { sessionId, answers },
      });
      const { data } = await request(workspace, actor);
      const { submittedAt, ...result } = grade;
      const record = {
        ...result,
        id: sessionId,
        section: "rw",
        date: new Date(submittedAt).toISOString(),
        category: "Craft & Structure",
        seconds: 40,
        answers: {},
        questionIds: answers.map((row) => row.id),
      };
      await put(workspace, { data: { ...data, tasks: [], practices: [record] } });
      assert.equal((await request(mini, actor)).previews.length, 1);
      await request(download, {
        ...actor,
        method: "POST",
        expectedAccountId: crypto.randomUUID(),
        status: 409,
      });
      if (browser)
        await runBrowser({
          browser,
          base,
          cookie: cookieJars.get(user),
          mode,
          theme,
          width,
        });
    }
  } finally {
    await browser?.close();
  }
}
