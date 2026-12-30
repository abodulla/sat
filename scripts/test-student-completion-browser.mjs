/** Real browser completion checks against loopback, example.test fixtures only. */
import assert from "node:assert/strict";
import { availableWorkspaceModes, dynamicWorkspaceEnabled } from "../lib/domain/workspace-experience.ts";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { switchStudentWorkspace } from "./test-student-workspaces-browser.mjs";

const delay = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function timeout(promise, label, milliseconds = 15000) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error(label)), milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const dateKey = (date) => date.toISOString().slice(0, 10);
function dayAfter(offset) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return dateKey(date);
}

export async function runStudentCompletionBrowser({
  base,
  studentCookie,
  instructorCookie,
  historyCookie,
  studentId,
}) {
  const origin = new URL(base);
  assert.ok(
    origin.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(origin.hostname),
    "Completion tests must use the isolated loopback server.",
  );
  for (const cookie of [studentCookie, instructorCookie, historyCookie])
    assert.match(cookie ?? "", /^sat_session_next=/);
  const api = async (
    cookie,
    path,
    { method = "GET", body, status = 200 } = {},
  ) => {
    const response = await fetch(new URL(path, base), {
      method,
      headers: {
        Cookie: cookie,
        Origin: origin.origin,
        "X-SAT-Request": "1",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const result = await response.json();
    assert.equal(
      response.status,
      status,
      `${method} ${path}: ${JSON.stringify(result)}`,
    );
    return result;
  };
  const profiles = await Promise.all(
    [studentCookie, instructorCookie, historyCookie].map((cookie) =>
      api(cookie, "/api/account/profile"),
    ),
  );
  assert.ok(
    profiles.every((result) => result.user.email.endsWith("@example.test")),
    "Browser test accounts must be isolated fixtures.",
  );
  assert.equal(profiles[0].user.id, studentId);
  assert.equal(profiles[0].user.role, "student");
  assert.equal(profiles[1].user.role, "instructor");
  assert.equal(profiles[2].user.role, "student");

  const rooms = (await api(studentCookie, "/api/classrooms")).classrooms;
  const managed =
    rooms.find(
      (room) =>
        room.name === "Managed fixture classroom" && room.status === "approved",
    ) ??
    rooms.find(
      (room) =>
        room.center && room.status === "approved" && room.role === "student",
    );
  assert.ok(
    managed,
    "The managed student must have an approved center classroom.",
  );
  const roomDetail = (await api(studentCookie, `/api/classrooms/${managed.id}`))
    .room;
  const session = roomDetail.events.find(
    (event) => Date.parse(event.endsAt ?? event.startsAt) > Date.now(),
  );
  assert.ok(
    session,
    "The managed fixture must contain an upcoming class session.",
  );
  const dueOn = dayAfter(2),
    targetDate = dayAfter(6);
  const assignmentTitle = "Browser planner deadline";
  const assignment = await api(
    instructorCookie,
    `/api/classrooms/${managed.id}/assignments`,
    {
      method: "POST",
      status: 201,
      body: {
        title: assignmentTitle,
        description: "Original isolated browser scheduling fixture",
        kind: "quiz",
        section: "math",
        difficulty: "all",
        count: 2,
        durationMinutes: 20,
        dueAt: `${dueOn}T18:00:00.000Z`,
        materialsDeclaration: "original",
        customQuestions: [],
        bankQuestionIds: [],
      },
    },
  );
  const secondRoomName = "Browser second conversation " + studentId.slice(0, 8);
  const second = await api(instructorCookie, "/api/classrooms", {
    method: "POST",
    status: 201,
    body: {
      action: "create",
      name: secondRoomName,
      description: "Isolated delayed-conversation regression fixture",
    },
  });
  await api(studentCookie, "/api/classrooms", {
    method: "POST",
    body: { action: "join", code: second.code },
  });
  await api(instructorCookie, `/api/classrooms/${second.id}/members`, {
    method: "POST",
    body: { action: "approve", studentId },
  });
  const firstMessage = "Managed classroom private greeting for this fixture.";
  const secondMessage = "Second classroom private greeting for this fixture.";
  for (const [roomId, body] of [
    [managed.id, firstMessage],
    [second.id, secondMessage],
  ])
    await api(instructorCookie, `/api/classrooms/${roomId}/messages`, {
      method: "POST",
      status: 201,
      body: { studentId, body },
    });

  const browser = await chromium.launch({ headless: true });
  const contexts = [],
    pages = [],
    issues = [],
    releaseGates = [];
  const artifactDir = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifactDir) await mkdir(artifactDir, { recursive: true });
  const screenshot = async (page, name, fullPage = false) => {
    if (artifactDir)
      await page.screenshot({
        path: join(artifactDir, name + ".png"),
        fullPage,
      });
  };
  const open = async (cookie, label) => {
    const [name, value] = cookie.split(";")[0].split("=");
    const context = await browser.newContext({
      baseURL: base,
      locale: "en-US",
      timezoneId: "UTC",
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    contexts.push(context);
    await context.addCookies([
      { name, value, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    const page = await context.newPage();
    pages.push({ page, label });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => issues.push(`${label}: ${error.message}`));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("navigation", { name: "Main navigation" }).waitFor();
    await page
      .getByRole("button", { name: "My Classrooms", exact: true })
      .waitFor();
    return page;
  };
  const navigate = async (page, group, label) => {
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    const toggle = nav.getByRole("button", { name: group, exact: true });
    if (
      (await toggle.count()) &&
      (await toggle.getAttribute("aria-expanded")) === "false"
    )
      await toggle.click();
    await nav.getByRole("button", { name: label, exact: true }).click();
  };
  const savedWorkspace = async (cookie, predicate, description) => {
    let latest;
    const deadline = Date.now() + 20000;
    do {
      latest = (await api(cookie, "/api/workspace")).data;
      if (predicate(latest)) return latest;
      await delay(200);
    } while (Date.now() < deadline);
    throw Error(
      `Workspace did not persist ${description}. Task titles: ${JSON.stringify(latest?.tasks?.map((task) => task.title))}`,
    );
  };
  const selectDay = async (page, key) => {
    await page.getByRole("button", { name: "Today", exact: true }).click();
    const today = new Date(),
      selected = new Date(key + "T12:00:00Z");
    const months =
      (selected.getUTCFullYear() - today.getUTCFullYear()) * 12 +
      selected.getUTCMonth() -
      today.getUTCMonth();
    for (let index = 0; index < Math.abs(months); index++)
      await page
        .getByRole("button", {
          name: months > 0 ? "Next month" : "Previous month",
        })
        .click();
    const label = selected.toLocaleDateString("en-US", {
      timeZone: "UTC",
      weekday: "long",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    await page
      .getByRole("button", { name: new RegExp("^" + escaped + ",") })
      .click();
  };

  try {
    const student = await open(studentCookie, "student");
    await navigate(student, "MY PROGRESS", "Calendar");
    await student
      .getByRole("heading", { name: "Study calendar", exact: true })
      .waitFor();
    const scheduleTask = student.getByRole("button", { name: "Schedule task", exact: true });
    await scheduleTask.click();
    const agenda = student.getByRole("region", { name: "Daily agenda", exact: true });
    const taskForm = agenda.locator("#calendar-task-form");
    const titleInput = taskForm.getByLabel("Study task", { exact: true });
    await titleInput.waitFor();
    assert.ok(await titleInput.evaluate(element => element === document.activeElement));
    await taskForm.getByRole("button", { name: "Close", exact: true }).click();
    await taskForm.waitFor({ state: "hidden" });
    assert.ok(await scheduleTask.evaluate(element => element === document.activeElement));
    await scheduleTask.click();
    const manualTitle = "Keep my manual math review";
    const completedTitle = "Completed personal reading review";
    const alternateMode = dynamicWorkspaceEnabled ? "dynamic" : "ai";
    // Exercise a real presentation change while the draft is open in either configuration.
    const changePresentation = async (mode) => {
      if (dynamicWorkspaceEnabled) return switchStudentWorkspace(student, mode);
      const shell = student.locator(".role-layout.role-student");
      const next = await shell.getAttribute("data-workspace-theme") === "light" ? "dark" : "light";
      await student.getByRole("button", { name: "Switch to " + next + " mode", exact: true }).click();
      await student.locator(`.role-layout[data-workspace-theme="${next}"]`).waitFor();
      assert.equal(await shell.getAttribute("data-workspace-variant"), "ai");
    };
    await titleInput.fill(manualTitle);
    await changePresentation(alternateMode);
    assert.equal(await titleInput.inputValue(), manualTitle, "Switching preserves an unsaved calendar task");
    await titleInput.scrollIntoViewIfNeeded();
    await screenshot(student, `workspaces-calendar-task-${alternateMode}`);
    await changePresentation("ai");
    assert.equal(await titleInput.inputValue(), manualTitle, "Switching back preserves the draft");
    for (const [title, minutes] of [
      [manualTitle, "10"],
      [completedTitle, "5"],
    ]) {
      await titleInput.fill(title);
      await taskForm
        .getByRole("combobox", { name: "Topic", exact: true })
        .selectOption(title === manualTitle ? "Math" : "Reading & Writing");
      await taskForm
        .getByLabel("Minutes", { exact: true })
        .fill(minutes);
      await taskForm
        .getByRole("button", { name: "Schedule", exact: true })
        .click();
      await agenda
        .getByRole("checkbox", { name: "Complete: " + title, exact: true })
        .waitFor();
    }
    for (const [view, title, subject] of [
      ["Calendar", completedTitle, "Reading & Writing"],
      ["Study Planner", manualTitle, "Math"],
    ]) {
      if (view !== "Calendar") {
        await navigate(student, "MY PROGRESS", view);
        const tasks = student.getByRole("region", { name: "Study tasks", exact: true });
        const newTask = tasks.getByRole("button", { name: "New task", exact: true });
        const draft = tasks.getByLabel("New study task", { exact: true });
        await newTask.press("Enter");
        assert.ok(await draft.evaluate(input => document.activeElement === input));
        await draft.fill("Planner draft");
        const filter = tasks.getByLabel("Study task filter");
        await filter.selectOption("all");
        await newTask.press("Enter");
        assert.equal(await draft.inputValue(), "Planner draft");
        await draft.clear();
        await filter.selectOption("day");
      }
      await student.getByRole("article").filter({ hasText: title })
        .getByRole("button", { name: "Practice topic" }).click();
      const setup = student.locator(".practice-builder");
      await setup.getByRole("button", { name: subject, pressed: true, exact: true }).waitFor();
      assert.equal(await setup.getByLabel("Topic", { exact: true }).inputValue(), "all");
    }
    await navigate(student, "MY PROGRESS", "Calendar");
    await student
      .getByRole("checkbox", {
        name: "Complete: " + completedTitle,
        exact: true,
      })
      .check();
    const beforePlan = await savedWorkspace(
      studentCookie,
      (data) =>
        data.tasks.some((task) => task.title === completedTitle && task.done),
      "manual calendar tasks",
    );
    const preservedTasks = beforePlan.tasks.filter((task) =>
      [manualTitle, completedTitle].includes(task.title),
    );
    assert.equal(preservedTasks.length, 2);
    await changePresentation(alternateMode);
    await student.reload({ waitUntil: "domcontentloaded" });
    await student.locator(`.role-layout[data-workspace-variant="${alternateMode}"]`).waitFor();
    await agenda.getByRole("checkbox", { name: "Complete: " + manualTitle, exact: true }).waitFor();
    assert.ok(await agenda.getByRole("checkbox", { name: "Mark incomplete: " + completedTitle, exact: true }).isChecked(),
      "The completed task remains checked after reload");
    assert.deepEqual((await api(studentCookie, "/api/workspace")).data.tasks, beforePlan.tasks,
      "Switching and reloading preserve saved study tasks");
    await changePresentation("ai");
    await selectDay(student, dateKey(new Date(session.startsAt)));
    const sessionCard = agenda
      .getByRole("article")
      .filter({ hasText: session.title });
    await sessionCard
      .getByRole("button", { name: "Open classroom", exact: true })
      .waitFor();
    await sessionCard
      .getByRole("button", { name: "Open classroom", exact: true })
      .click();
    await student
      .getByRole("heading", { name: "Class calendar", exact: true })
      .waitFor();
    await navigate(student, "MY PROGRESS", "Calendar");
    await selectDay(student, dueOn);
    const deadlineCard = agenda
      .getByRole("article")
      .filter({ hasText: assignmentTitle });
    await deadlineCard
      .getByRole("button", { name: "Open assignment", exact: true })
      .waitFor();
    assert.match(await deadlineCard.innerText(), /Due /);
    await screenshot(student, "student-classroom-calendar", true);

    await navigate(student, "MY PROGRESS", "Study Planner");
    const planner = student.getByRole("region", {
      name: "Adaptive study planner",
    });
    await planner.waitFor();
    const weekdays = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    const restDay = new Date(dayAfter(1) + "T12:00:00Z").getUTCDay();
    const availability = weekdays.map((_, index) =>
      index === restDay ? 0 : 120,
    );
    for (let index = 0; index < weekdays.length; index++)
      await planner
        .getByRole("spinbutton", { name: weekdays[index], exact: true })
        .fill(String(availability[index]));
    await planner
      .getByLabel("Target SAT date (optional)", { exact: true })
      .fill(targetDate);
    await planner
      .getByRole("button", { name: "Save availability", exact: true })
      .click();
    const savedPreferences = await savedWorkspace(
      studentCookie,
      (data) =>
        data.studyPreferences?.targetDate === targetDate &&
        JSON.stringify(data.studyPreferences.weekdayMinutes) ===
          JSON.stringify(availability),
      "weekly study availability",
    );
    assert.deepEqual(
      savedPreferences.tasks,
      beforePlan.tasks,
      "Saving availability must not schedule tasks without approval.",
    );
    await planner
      .getByRole("button", { name: "Generate my plan", exact: true })
      .click();
    await planner
      .getByRole("heading", { name: "Your personalized schedule", exact: true })
      .waitFor();
    await planner.getByText("View complete weekly schedule", { exact: true }).click();
    await planner
      .getByRole("cell", { name: "Work on " + assignmentTitle, exact: true })
      .waitFor();
    assert.deepEqual(
      (await api(studentCookie, "/api/workspace")).data.tasks,
      beforePlan.tasks,
      "Previewing an adaptive plan must not write tasks.",
    );
    await changePresentation(alternateMode);
    await planner.getByRole("heading", { name: "Your personalized schedule", exact: true }).waitFor();
    await planner.getByRole("cell", { name: "Work on " + assignmentTitle, exact: true }).waitFor();
    await screenshot(student, `workspaces-planner-preview-${alternateMode}`, true);
    await changePresentation("ai");
    await screenshot(student, "student-planner-preview", true);
    await planner
      .getByRole("button", { name: "Apply study plan", exact: true })
      .click();
    const planned = await savedWorkspace(
      studentCookie,
      (data) =>
        data.tasks.some(
          (task) => task.generatedPlan?.assignmentId === assignment.id,
        ),
      "the approved study proposal",
    );
    for (const task of preservedTasks)
      assert.deepEqual(
        planned.tasks.find((item) => item.id === task.id),
        task,
        "Applying generated work must preserve manual and completed tasks.",
      );
    const generated = planned.tasks.filter((task) => task.generatedPlan);
    assert.ok(generated.length > 0);
    assert.ok(generated.every((task) => task.scheduledFor < targetDate));
    assert.ok(
      generated.every(
        (task) =>
          new Date(task.scheduledFor + "T12:00:00Z").getUTCDay() !== restDay,
      ),
    );
    assert.ok(
      generated.find(
        (task) => task.generatedPlan.assignmentId === assignment.id,
      ).scheduledFor <= dueOn,
    );
    await student.reload({ waitUntil: "domcontentloaded" });
    await navigate(student, "MY PROGRESS", "Study Planner");
    await planner.waitFor();
    assert.equal(
      await planner.getByLabel("Target SAT date (optional)").inputValue(),
      targetDate.slice(5,7) + "/" + targetDate.slice(8,10) + "/" + targetDate.slice(0,4),
    );
    for (let index = 0; index < weekdays.length; index++)
      assert.equal(
        await planner
          .getByRole("spinbutton", { name: weekdays[index], exact: true })
          .inputValue(),
        String(availability[index]),
      );
    await planner
      .getByRole("button", { name: "Generate my plan", exact: true })
      .click();
    const alreadyScheduled = planner.getByRole("button", {
      name: "No changes needed",
      exact: true,
    });
    await alreadyScheduled.waitFor();
    assert.equal(await alreadyScheduled.isDisabled(), true);
    assert.deepEqual(
      (await api(studentCookie, "/api/workspace")).data.tasks,
      planned.tasks,
      "A repeat preview must not duplicate an applied plan.",
    );
    await student.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await student.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 2,
      ),
      "The adaptive planner must fit the mobile viewport.",
    );
    await screenshot(student, "student-planner-mobile");
    await student.setViewportSize({ width: 1440, height: 1000 });

    // Marking a personal reminder done must still lead to its exact classroom
    // activity, without submitting it for the learner.
    const checklist = student.getByRole("region", { name: "Study tasks", exact: true });
    await checklist.getByLabel("Study task filter").selectOption("all");
    const reminder = checklist.getByRole("article").filter({ hasText: assignmentTitle });
    await reminder.getByRole("checkbox").check();
    await savedWorkspace(studentCookie, data => data.tasks.some(task =>
      task.generatedPlan?.assignmentId === assignment.id && task.done
    ), "completed classroom reminder");
    await reminder.getByRole("button", { name: "Open classroom activity" }).click();
    const targetActivity = student.locator("#student-classroom-activity-" + assignment.id);
    await targetActivity.getByRole("heading", { name: assignmentTitle, exact: true }).waitFor();
    await targetActivity.getByText("To do", { exact: true }).waitFor();
    const afterReminder = (await api(studentCookie, "/api/classrooms/" + managed.id)).room;
    assert.ok(!afterReminder.submissions.some(item => item.assignmentId === assignment.id));

    await navigate(student, "PERSONAL", "Profile & Settings");
    const studentName = "Managed Learner Browser Update";
    await student.getByLabel("Display name", { exact: true }).fill(studentName);
    await student
      .getByLabel("Target SAT score", { exact: true })
      .fill("1540");
    await student
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await savedWorkspace(
      studentCookie,
      (data) => data.name === studentName && data.target === 1540,
      "student profile and SAT target",
    );
    assert.equal(
      (await api(studentCookie, "/api/account/profile")).user.name,
      studentName,
    );
    await student.reload({ waitUntil: "domcontentloaded" });
    await navigate(student, "PERSONAL", "Profile & Settings");
    assert.equal(
      await student.getByLabel("Display name", { exact: true }).inputValue(),
      studentName,
    );
    assert.equal(
      await student.getByLabel("Target SAT score").inputValue(),
      "1540",
    );
    await screenshot(student, "student-profile-saved", true);

    // A second device's rename must leave the local name/target drafts visible.
    await student
      .getByLabel("Display name", { exact: true })
      .fill("Unsaved learner name draft");
    await student.getByLabel("Target SAT score").fill("1550");
    for (const variant of availableWorkspaceModes.toReversed()) {
      await switchStudentWorkspace(student, variant);
      assert.equal(await student.getByLabel("Display name", { exact: true }).inputValue(),
        "Unsaved learner name draft", `Display-name draft stays visible in ${variant}`);
      assert.equal(await student.getByLabel("Target SAT score").inputValue(),
        "1550", `SAT target draft stays visible in ${variant}`);
      assert.equal((await api(studentCookie, "/api/account/profile")).user.name, studentName);
      assert.equal((await api(studentCookie, "/api/workspace")).data.target, 1540,
        "Switching does not save draft profile fields");
      if (variant === "dynamic") await screenshot(student, "workspaces-profile-draft-dynamic", true);
    }
    await api(studentCookie, "/api/account/profile", {
      method: "PUT",
      body: { name: "Remote fixture name", expectedName: studentName },
    });
    await student
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await student
      .getByRole("alert")
      .filter({ hasText: "Your account name changed elsewhere" })
      .waitFor();
    assert.equal(
      await student.getByLabel("Display name", { exact: true }).inputValue(),
      "Unsaved learner name draft",
    );
    assert.equal(
      await student
        .getByRole("button", { name: "Save profile", exact: true })
        .isDisabled(),
      true,
    );
    await screenshot(student, "student-profile-conflict");
    await student
      .getByRole("button", { name: "Load current name", exact: true })
      .click();
    await student.waitForFunction(
      () =>
        document.querySelector("#profile-name")?.value ===
        "Remote fixture name",
    );
    assert.equal(
      await student.getByLabel("Target SAT score").inputValue(),
      "1550",
    );
    await student.getByLabel("Display name", { exact: true }).fill(studentName);
    await student
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await savedWorkspace(
      studentCookie,
      (data) => data.name === studentName && data.target === 1550,
      "the explicitly reviewed profile conflict",
    );

    const instructor = await open(instructorCookie, "instructor");
    await navigate(instructor, "ACCOUNT", "Settings");
    await instructor
      .getByLabel("Your display name", { exact: true })
      .fill("Managed Instructor Browser Update");
    await instructor
      .getByRole("button", { name: "Save account name", exact: true })
      .click();
    await instructor
      .getByText("Account name saved.", { exact: true })
      .waitFor();
    await instructor.reload({ waitUntil: "domcontentloaded" });
    await navigate(instructor, "ACCOUNT", "Settings");
    assert.equal(
      await instructor
        .getByLabel("Your display name", { exact: true })
        .inputValue(),
      "Managed Instructor Browser Update",
    );
    await screenshot(instructor, "instructor-profile-saved", true);

    // Hold real responses after the server processes them, then switch rooms.
    await student.bringToFront();
    await navigate(student, "MY CLASSROOM", "Messages");
    await student
      .getByRole("heading", { name: "Instructor messages", exact: true })
      .waitFor();
    const conversations = student.getByRole("navigation", {
      name: "Instructor conversations",
    });
    const firstRoom = conversations
      .getByRole("button")
      .filter({ hasText: managed.name });
    const secondRoom = conversations
      .getByRole("button")
      .filter({ hasText: secondRoomName });
    const thread = student.locator(".student-private-messages-thread");
    const editor = student.getByLabel("Write a private message", {
      exact: true,
    });
    await firstRoom.click();
    await thread
      .getByRole("article")
      .getByText(firstMessage, { exact: true })
      .waitFor();
    const firstDraft = "My first-room draft is private to the first room.";
    const secondDraft = "My second-room draft stays with the second room.";
    await editor.fill(firstDraft);
    const getReady = deferred(),
      getRelease = deferred(),
      getFinished = deferred();
    releaseGates.push(getRelease.resolve);
    let heldGet = false;
    const secondRoute = (url) =>
      url.pathname === `/api/classrooms/${second.id}/messages` && !url.search;
    const getHandler = async (route) => {
      if (route.request().method() !== "GET" || heldGet)
        return route.continue();
      heldGet = true;
      try {
        const response = await route.fetch();
        getReady.resolve();
        await getRelease.promise;
        await route.fulfill({ response }).catch(() => {}); // A switched-away fetch is intentionally aborted.
      } finally {
        getFinished.resolve();
      }
    };
    await student.route(secondRoute, getHandler);
    await secondRoom.click();
    await timeout(
      getReady.promise,
      "Second-room response was not intercepted.",
    );
    await thread.getByText("Loading conversation…", { exact: true }).waitFor();
    assert.equal(
      await thread.getByRole("article").count(),
      0,
      "The first thread must not appear under the second room while loading.",
    );
    await editor.fill(secondDraft);
    await firstRoom.click();
    assert.equal(await editor.inputValue(), firstDraft);
    getRelease.resolve();
    await timeout(
      getFinished.promise,
      "Delayed second-room response did not finish.",
    );
    await student.unroute(secondRoute, getHandler);
    await thread
      .getByRole("article")
      .getByText(firstMessage, { exact: true })
      .waitFor();
    assert.equal(
      await thread
        .getByRole("article")
        .getByText(secondMessage, { exact: true })
        .count(),
      0,
    );
    await secondRoom.click();
    await thread
      .getByRole("article")
      .getByText(secondMessage, { exact: true })
      .waitFor();
    assert.equal(await editor.inputValue(), secondDraft);

    const postReady = deferred(),
      postRelease = deferred(),
      postFinished = deferred();
    releaseGates.push(postRelease.resolve);
    let heldPost = false;
    const firstRoute = (url) =>
      url.pathname === `/api/classrooms/${managed.id}/messages` && !url.search;
    const postHandler = async (route) => {
      if (route.request().method() !== "POST" || heldPost)
        return route.continue();
      heldPost = true;
      try {
        const response = await route.fetch();
        assert.equal(response.status(), 201);
        postReady.resolve();
        await postRelease.promise;
        await route.fulfill({ response });
      } finally {
        postFinished.resolve();
      }
    };
    await student.route(firstRoute, postHandler);
    await firstRoom.click();
    await thread
      .getByRole("article")
      .getByText(firstMessage, { exact: true })
      .waitFor();
    await student.getByRole("button", { name: "Send", exact: true }).click();
    await timeout(
      postReady.promise,
      "First-room send response was not intercepted.",
    );
    await secondRoom.click();
    assert.equal(await editor.inputValue(), secondDraft);
    await firstRoom.click();
    const newerFirstDraft = "A newer unsent follow-up in the first room.";
    await editor.fill(newerFirstDraft);
    await secondRoom.click();
    postRelease.resolve();
    await timeout(
      postFinished.promise,
      "Delayed first-room send response did not finish.",
    );
    await student.unroute(firstRoute, postHandler);
    await firstRoom.getByText(firstDraft, { exact: true }).waitFor();
    assert.equal(
      await editor.inputValue(),
      secondDraft,
      "A send completing in another room must not clear this room's draft.",
    );
    assert.equal(
      await thread
        .getByRole("article")
        .getByText(firstDraft, { exact: true })
        .count(),
      0,
    );
    await firstRoom.click();
    await thread
      .getByRole("article")
      .getByText(firstDraft, { exact: true })
      .waitFor();
    assert.equal(
      await editor.inputValue(),
      newerFirstDraft,
      "A delayed success must not clear a newer draft in its own room.",
    );
    const secondThread = await api(
      studentCookie,
      `/api/classrooms/${second.id}/messages?preview=1`,
    );
    assert.ok(
      !secondThread.thread.messages.some(
        (message) => message.body === firstDraft,
      ),
    );
    await screenshot(student, "student-conversation-isolation");

    await navigate(student, "MY CLASSROOM", "My Teachers");
    await student.getByRole("heading", { name: "My Teachers", level: 2 }).waitFor();
    const followUp = "Which room needs my reply?";
    for (const room of [managed, second]) {
      await api(instructorCookie, `/api/classrooms/${room.id}/messages`, {
        method: "POST",
        status: 201,
        body: { studentId, body: followUp + " " + room.id },
      });
    }
    // A directory outage must leave separately loaded requests and read status intact.
    const classroomList = url => url.pathname === "/api/classrooms";
    const parentRequests = url => url.pathname === "/api/consent-links" && url.searchParams.get("kind") === "parent";
    const notificationStatus = url => url.pathname === "/api/student/notifications";
    await student.route(classroomList, route => route.fulfill({
      status: 503, json: { error: "Temporary directory failure" },
    }));
    await student.route(parentRequests, route => route.fulfill({
      json: { kind: "parent", view: "incoming", serverTime: Date.now(), links: [{
        id: "pending-example", status: "pending", email: "parent@example.test", requestedAt: new Date().toISOString(),
      }] },
    }));
    await student.route(notificationStatus, route => route.fulfill({
      json: { readIds: ["family-pending-example"] },
    }));
    await navigate(student, "PERSONAL", "Notifications");
    const retryUpdates = student.getByRole("button", { name: "Retry updates", exact: true });
    await retryUpdates.waitFor();
    await student.getByRole("alert").filter({ hasText: "Could not load classroom updates." }).waitFor();
    const parentAlert = student.getByRole("article").filter({ hasText: "Parent connection request" });
    await parentAlert.waitFor();
    await student.getByRole("button", { name: /^Unread \(/ }).click();
    assert.equal(await parentAlert.count(), 0, "Read requests should stay out of the unread list.");
    await student.unroute(classroomList);
    await student.unroute(parentRequests);
    await student.unroute(notificationStatus);

    // A missing classroom response must not produce an empty success state.
    // Retrying should restore its alerts without losing the other previews.
    const unavailableRoom = (url) => url.pathname === `/api/classrooms/${managed.id}`;
    await student.route(unavailableRoom, route => route.fulfill({
      status: 503, json: { error: "Temporary classroom failure" },
    }));
    await retryUpdates.click();
    await student.getByRole("button", { name: "Open messages", exact: true }).first().waitFor();
    await retryUpdates.waitFor();
    assert.equal(await student.getByRole("heading", { name: /caught up/i }).count(), 0);
    assert.equal(await student.getByRole("button", { name: "Mark all read" }).count(), 0);
    await student.unroute(unavailableRoom);
    await retryUpdates.click();
    await student.getByText("Assignment: " + assignmentTitle, { exact: true }).waitFor();
    await retryUpdates.waitFor({ state: "hidden" });

    // Opening an alert must select that classroom instead of reading the
    // first conversation in the directory, even with the same instructor.
    const approved = (await api(studentCookie, "/api/classrooms")).classrooms
      .filter(room => room.role === "student" && room.status === "approved");
    const target = approved[0].id === managed.id ? second : managed;
    const targetMessage = followUp + " " + target.id;
    const unreadRoom = target.id === managed.id ? second : managed;
    const previousSize = student.viewportSize();
    await student.setViewportSize({ width: 320, height: 740 });
    await student.locator(".student-alerts article")
      .filter({ hasText: target.id === managed.id ? managed.name : secondRoomName })
      .getByRole("button", { name: "Open messages", exact: true }).click();
    await thread.getByRole("article").getByText(targetMessage, { exact: true }).waitFor();
    assert.equal(await (target.id === managed.id ? firstRoom : secondRoom).getAttribute("aria-pressed"), "true");
    assert.ok((await api(studentCookie, `/api/classrooms/${unreadRoom.id}/messages?preview=1`)).unreadCount > 0);
    await student.waitForFunction(() => {
      const selected = document.querySelector('.student-private-messages-list [aria-pressed="true"]');
      if (!selected) return false;
      const box = selected.getBoundingClientRect();
      const list = selected.parentElement.getBoundingClientRect();
      return box.left >= list.left - 1 && box.right <= list.right + 1;
    });
    await screenshot(student, "student-alert-conversation", true);
    if (previousSize) await student.setViewportSize(previousSize);

    // Approval disappears after the alert loads. Refresh must not read a different thread.
    await navigate(student, "PERSONAL", "Notifications");
    const followUpAlert = student.locator(".student-alerts article")
      .filter({ hasText: unreadRoom.id === managed.id ? managed.name : secondRoomName })
      .getByRole("button", { name: "Open messages", exact: true });
    await followUpAlert.waitFor();
    const opened = [];
    const trackThread = request => {
      const url = new URL(request.url());
      if (/^\/api\/classrooms\/[^/]+\/messages$/.test(url.pathname) && !url.search)
        opened.push(url.pathname);
    };
    await student.route(classroomList, route => route.fulfill({
      json: {classrooms: approved.filter(room => room.id !== unreadRoom.id)},
    }));
    student.on("request", trackThread);
    try {
      await followUpAlert.click();
      const unavailable = student.getByRole("alert").filter({hasText:"no longer available"});
      await unavailable.waitFor();
      await student.locator(".role-operation-header").getByRole("button", {name:"Refresh", exact:true}).click();
      await student.locator(".role-operation-header button:enabled").waitFor();
      await unavailable.waitFor();
      assert.equal(await editor.count(), 0);
      assert.deepEqual(opened, []);
    } finally {
      student.off("request", trackThread);
      await student.unroute(classroomList);
    }

    const history = await open(historyCookie, "history-student");
    await navigate(history, "LEARNING", "Practice");
    const builder=history.locator(".practice-builder");
    await builder.getByRole("heading",{name:"Choose your next practice set",exact:true}).waitFor();
    const summary=builder.getByRole("region",{name:"Your session",exact:true});
    await builder.getByRole("button",{name:"Math",exact:true}).click();
    assert.equal(await builder.getByRole("button",{name:"Math",exact:true}).getAttribute("aria-pressed"),"true");
    await builder.getByLabel("Topic",{exact:true}).selectOption("Algebra");
    await builder.getByRole("button",{name:"12 questions",exact:true}).click();
    await builder.getByRole("button",{name:"Medium",exact:true}).click();
    await builder.getByRole("button",{name:"15 min",exact:true}).click();
    for(const label of ["Math","Algebra","12","Medium","15 min"])await summary.getByText(label,{exact:true}).waitFor();
    await builder.getByRole("button",{name:"Reading & Writing",exact:true}).click();
    assert.equal(await builder.getByLabel("Topic",{exact:true}).inputValue(),"all");
    assert.equal(await builder.getByLabel("Skill",{exact:true}).inputValue(),"all");
    const mixed = builder.getByRole("button", { name: "Mixed practice", exact: true });
    await mixed.click();
    const topic = builder.getByLabel("Topic", { exact: true });
    await topic.selectOption("Algebra");
    await summary.getByText("Math", { exact: true }).waitFor();
    await builder.getByText("This topic limits your set to Math · Algebra.").waitFor();
    await topic.selectOption("all");
    await builder.getByLabel("Skill", { exact: true }).selectOption("transitions");
    await mixed.click();
    assert.equal(await builder.getByLabel("Skill", { exact: true }).inputValue(), "transitions");
    await summary.getByText("Reading & Writing", { exact: true }).waitFor();
    await summary.getByText("Expression of Ideas", { exact: true }).waitFor();
    await builder.getByText("This skill limits your set to Reading & Writing · Expression of Ideas.").waitFor();
    const originalViewport=history.viewportSize();
    await history.setViewportSize({width:390,height:844});
    assert.ok(await builder.evaluate(element=>element.getBoundingClientRect().right<=window.innerWidth+2),
      "Practice setup must fit a narrow viewport");
    if(originalViewport)await history.setViewportSize(originalViewport);
    await history.getByText("Numeric-entry Math practice", { exact: true }).waitFor();
    const archiveRequest = url => url.pathname === "/api/exams/history";
    await history.route(archiveRequest, route => route.fulfill({
      status: 503, json: { error: "Temporary archive failure" },
    }));
    await history.reload({ waitUntil: "domcontentloaded" });
    const retryHistory = history.getByRole("button", { name: "Retry exam history", exact: true });
    await retryHistory.waitFor();
    await navigate(history, "LEARNING", "SAT Exams");
    const catalog = history.locator(".student-exam-catalog");
    await catalog.getByRole("heading", { name: "SAT Exam Simulator", exact: true }).waitFor();
    assert.equal(await catalog.getByText("No completed exams yet.").count(), 0);
    await history.unroute(archiveRequest);
    await retryHistory.click();
    assert.equal(await catalog.locator(".student-exam-format-card").count(), 2);
    await catalog.getByRole("button", {name:"Browse latest SAT exams",exact:true}).click();
    const demoCard=catalog.locator(".latest-sat-form-card").filter({hasText:"SAT Studio Practice · Form A"});
    await demoCard.getByText("Original SAT Studio practice questions",{exact:true}).waitFor();
    await demoCard.getByRole("button",{name:"Open exam",exact:true}).click();
    const formDialog=history.getByRole("dialog",{name:"SAT Studio Practice · Form A"});
    await formDialog.getByRole("button",{name:"Start Full Exam",exact:true}).waitFor();
    assert.equal(await formDialog.locator(".sat-form-module-card").count(),4);
    await formDialog.getByRole("button",{name:"Start Math · Module 2",exact:true}).click();
    await history.getByRole("heading",{name:"Before you begin",exact:true}).waitFor();
    await history.getByRole("button",{name:"Back to exam formats",exact:true}).click();
    await catalog.getByRole("button", {name:"All exam categories",exact:true}).click();
    await catalog.getByRole("button", {name:"Open practice tests",exact:true}).click();
    assert.equal(await catalog.locator(".student-exam-format-card").count(), 4);
    assert.equal(await catalog.getByText("Numeric-entry Math practice", { exact: true }).count(), 0);
    for (const name of ["Start 98-question adaptive practice", "Start 98-question practice", "Start adaptive practice", "Start timed mock"]) {
      await catalog.getByRole("button", { name, exact: true }).waitFor();
    }
    await history.waitForFunction(
      () => document.querySelectorAll(".exam-history-row").length === 26,
      null,
      { timeout: 30000 },
    );
    await screenshot(history, "student-archived-history", true);
    await history.locator(".exam-history-row").last().click();
    await history
      .getByRole("heading", { name: "Your exam results", exact: true })
      .waitFor();
    await history.locator(".exam-review details summary").first().click();
    assert.equal(
      (
        await history.locator(".exam-review .passage").first().textContent()
      ).trim(),
      "Archive fixture passage 0\nSecond paragraph.",
    );
    const allHistory = await api(historyCookie, "/api/exams/history?limit=50");
    assert.equal(allHistory.total, 26);
    const reviewed = allHistory.records[0].modules
      .flatMap((module) => module.review)
      .find((item) => item.prompt === "Archived reading fixture question 25");
    assert.ok(
      reviewed,
      "The archived fixture should contain a completed Reading & Writing mistake with its passage.",
    );
    await navigate(history, "MY PROGRESS", "Analytics");
    const analytics=history.locator(".student-analytics");
    await analytics.getByRole("heading",{name:"Performance analytics",exact:true}).waitFor();
    await analytics.getByRole("combobox",{name:"Activity source",exact:true}).selectOption("sat-exam");
    const metrics=analytics.getByRole("region",{name:"Performance summary"});
    await metrics.locator(".analytics-metric").filter({hasText:"Completed sessions"}).locator("strong").filter({hasText:/^26$/}).waitFor();
    await analytics.getByRole("img",{name:/correct, .* correct and .* missed/}).waitFor();
    assert.equal(await analytics.locator(".sat-chart-draw").count(),1);
    assert.equal(await analytics.locator(".sat-chart-arc").count(),1);
    const trendData=analytics.getByRole("region",{name:"Accuracy trend",exact:true}).locator(".analytics-trend__data");
    const arrow=await trendData.locator("summary>svg").boundingBox();
    assert.ok(arrow&&arrow.width<=17&&arrow.height<=17,"The chart data chevron stays compact.");
    await trendData.locator("summary").click();
    assert.equal(await trendData.evaluate(el=>el.open),true);
    await trendData.locator("summary").click();
    assert.equal(await trendData.evaluate(el=>el.open),false);
    await history.emulateMedia({reducedMotion:"reduce"});
    assert.equal(await analytics.locator(".sat-chart-arc").evaluate(el=>getComputedStyle(el).animationName),"none");
    await history.emulateMedia({reducedMotion:"no-preference"});
    await analytics.getByRole("combobox",{name:"Activity source",exact:true}).selectOption("practice");
    await metrics.locator(".analytics-metric").filter({hasText:"Completed sessions"}).locator("strong").filter({hasText:/^0$/}).waitFor();
    await navigate(history, "MY PROGRESS", "Mistake-to-Mastery");
    const notebook = history.getByRole("region", {
      name: "Completed mistake review",
    });
    await notebook
      .getByRole("combobox", { name: "SAT section", exact: true })
      .selectOption("rw");
    await notebook
      .getByRole("combobox", { name: "Source", exact: true })
      .selectOption("sat-exam");
    await notebook
      .getByLabel("Search question", { exact: true })
      .fill(reviewed.prompt);
    await notebook.getByRole("status").filter({ hasText: "Mistake 1 of 1" }).waitFor();
    const result = notebook.getByRole("article");
    await result.getByRole("heading", { name: reviewed.prompt, exact: true }).waitFor();
    const passage = result.locator('[aria-label="Question passage"]');
    assert.equal((await passage.textContent()).trim(), reviewed.passage.trim());
    assert.equal(
      await passage.evaluate((element) => getComputedStyle(element).whiteSpace),
      "pre-wrap",
    );
    assert.equal(await notebook.getByRole("article").count(),1,"Only one completed mistake should render.");
    await result.getByRole("button",{name:"Explain this mistake",exact:true}).click();
    await result.getByRole("region",{name:"Mistake explanation",exact:true}).waitFor();
    await result.getByRole("button",{name:"Hide explanation",exact:true}).click();
    assert.equal(await result.getByRole("region",{name:"Mistake explanation",exact:true}).count(),0);
    assert.equal(await result.getByRole("button",{name:"Next mistake",exact:true}).isDisabled(),true);
    await screenshot(history, "student-mistake-passage");
    await history.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await history.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 2,
      ),
      "Mistake review must fit a mobile screen.",
    );
    await screenshot(history, "student-mistake-mobile");
    await history.setViewportSize({ width: 1440, height: 1000 });
    await history.getByRole("button",{name:"Mastery & recovery",exact:true}).click();
    const recovery=history.getByRole("region",{name:"Mistake-to-Mastery practice verification",exact:true});
    await recovery.waitFor();
    assert.ok(await recovery.locator(".mastery-topic").count()>0);
    await recovery.getByRole("button",{name:"Verified",exact:true}).click();
    assert.equal(await recovery.locator('.mastery-topic[data-verified="false"]').count(),0);
    await recovery.getByRole("button",{name:"In recovery",exact:true}).click();
    assert.ok(await recovery.locator('.mastery-topic[data-verified="false"]').count()>0);
    await recovery.getByRole("button",{name:"Start fresh-question recovery",exact:true}).first().click();
    await history.getByRole("heading",{name:"Choose your next practice set",exact:true}).waitFor();
    await history.getByText("New-question review",{exact:true}).waitFor();
    await navigate(history, "PERSONAL", "Profile & Settings");
    assert.equal(await history.getByRole("button", { name: "Export JSON backup", exact: true }).count(), 0);
    await history.getByText("Data & recovery", { exact: true }).click();
    const downloadPromise = history.waitForEvent("download");
    await history
      .getByRole("button", { name: "Export JSON backup", exact: true })
      .click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), "sat-studio-backup.json");
    const downloaded = JSON.parse(
      await readFile(await download.path(), "utf8"),
    );
    assert.equal(downloaded.mockExams.length, 26);
    assert.deepEqual(
      downloaded.mockExams.map((item) => item.id).sort(),
      allHistory.records.map((item) => item.id).sort(),
    );
    assert.equal(
      downloaded.activeExam,
      undefined,
      "The standard backup must not include active exam credentials.",
    );
    assert.equal(
      (await api(historyCookie, "/api/workspace")).data.mockExams.length,
      0,
      "Browsing/exporting hydrated history must not repopulate the bounded workspace cache.",
    );

    // Both imports use the real file picker and confirmation. The second adds
    // only an older result, so a hook watching recent-cache IDs cannot detect it.
    const importHistoryBackup = async (payload, name) => {
      await history.waitForFunction(() => document.querySelector('.student-recovery-settings input[type="file"]:enabled'));
      const confirmation = history.waitForEvent("dialog");
      await Promise.all([
        history
          .locator('input[type="file"][accept=".json,application/json"]')
          .setInputFiles({
            name,
            mimeType: "application/json",
            buffer: Buffer.from(JSON.stringify(payload)),
          }),
        confirmation.then(async (dialog) => {
          assert.equal(dialog.type(), "confirm");
          assert.match(dialog.message(), /Replace your saved progress/);
          await dialog.accept();
        }),
      ]);
    };
    await importHistoryBackup(downloaded, "existing-history-26.json");
    const warmedWorkspace = await savedWorkspace(
      historyCookie,
      (data) => data.mockExams?.length === 20,
      "the imported recent exam cache",
    );
    const recentCacheIds = warmedWorkspace.mockExams.map((item) => item.id);
    await navigate(history, "LEARNING", "SAT Exams");
    await history.waitForFunction(
      () => document.querySelectorAll(".exam-history-row").length === 26,
      null,
      { timeout: 30000 },
    );

    const oldest = [...downloaded.mockExams].sort((left, right) =>
      left.completedAt.localeCompare(right.completedAt),
    )[0];
    const olderResult = {
      ...structuredClone(oldest),
      id: "history-browser-older-27",
      startedAt: new Date(Date.parse(oldest.startedAt) - 86400000).toISOString(),
      completedAt: new Date(Date.parse(oldest.completedAt) - 86400000).toISOString(),
    };
    await navigate(history, "PERSONAL", "Profile & Settings");
    await history.getByText("Data & recovery", { exact: true }).click();
    await importHistoryBackup(
      { ...downloaded, mockExams: [...downloaded.mockExams, olderResult] },
      "existing-history-plus-older-27.json",
    );
    await history.waitForFunction(
      async () => {
        const response = await fetch("/api/exams/history?limit=50", {
          cache: "no-store",
        });
        return response.ok && (await response.json()).total === 27;
      },
      null,
      { timeout: 30000, polling: 200 },
    );
    assert.deepEqual(
      (await api(historyCookie, "/api/workspace")).data.mockExams.map(
        (item) => item.id,
      ),
      recentCacheIds,
      "Adding an older archive entry must preserve the exact recent cache IDs.",
    );
    // Navigate within the mounted workspace without a reload: refreshed data
    // must reach both the history list and the full JSON export immediately.
    await navigate(history, "LEARNING", "SAT Exams");
    await history.waitForFunction(
      () => document.querySelectorAll(".exam-history-row").length === 27,
      null,
      { timeout: 30000 },
    );
    await screenshot(history, "student-imported-older-history", true);
    await navigate(history, "PERSONAL", "Profile & Settings");
    await history.getByText("Data & recovery", { exact: true }).click();
    const refreshedDownloadPromise = history.waitForEvent("download");
    await history
      .getByRole("button", { name: "Export JSON backup", exact: true })
      .click();
    const refreshedDownload = await refreshedDownloadPromise;
    const refreshedBackup = JSON.parse(
      await readFile(await refreshedDownload.path(), "utf8"),
    );
    assert.equal(refreshedBackup.mockExams.length, 27);
    assert.deepEqual(
      refreshedBackup.mockExams.map((item) => item.id).sort(),
      [...downloaded.mockExams.map((item) => item.id), olderResult.id].sort(),
      "The immediate export must include the newly imported older record.",
    );
    assert.equal(refreshedBackup.activeExam, undefined);
    const refreshedHistory = await api(historyCookie, "/api/exams/history?limit=50");
    assert.equal(refreshedHistory.total, 27);
    assert.ok(refreshedHistory.records.some((record) => record.id === olderResult.id));
    await history.reload();
    await navigate(history, "LEARNING", "SAT Exams");
    await history.waitForFunction(
      () => document.querySelectorAll(".exam-history-row").length === 27,
      null,
      { timeout: 30000 },
    );
    assert.deepEqual(
      (await api(historyCookie, "/api/workspace")).data.mockExams.map(
        (item) => item.id,
      ),
      recentCacheIds,
      "Refreshing and exporting 27 archived records must keep the recent cache bounded.",
    );
    assert.deepEqual(
      issues,
      [],
      "Browser completion flows must not emit uncaught React/runtime errors.",
    );
    console.log(
      "PASS: student planner preview/apply/persistence, preserved manual work, real classroom calendar, profile conflict/reload, isolated delayed conversations, archived reviews, and older-history imports.",
    );
  } catch (error) {
    for (const { page, label } of pages) {
      await screenshot(page, `student-completion-failure-${label}`).catch(
        () => {},
      );
    }
    throw error;
  } finally {
    for (const release of releaseGates) release();
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
}
