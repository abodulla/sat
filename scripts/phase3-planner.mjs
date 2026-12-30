import assert from "node:assert/strict";
import { join } from "node:path";

// This fixture already has practice evidence from checkReplay.
export async function checkPlanner({ page, go, mode, theme }) {
  async function capture(name) {
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 2,
      ),
      name + " fits the viewport",
    );
    if (process.env.SAT_TEST_ARTIFACT_DIR)
      await page.screenshot({
        path: join(
          process.env.SAT_TEST_ARTIFACT_DIR,
          "phase3-" + mode + "-" + theme + "-" + page.viewportSize().width + "-" + name + ".png",
        ),
        animations: "disabled",
      });
  }
  const saved = (predicate) =>
    page.waitForResponse((response) => {
      const request = response.request();
      return (
        new URL(response.url()).pathname === "/api/workspace" &&
        request.method() === "PUT" &&
        response.ok() &&
        predicate(request.postDataJSON().data.tasks)
      );
    });
  const tasks = async () => {
    const result = await page.request.get("/api/workspace");
    assert.ok(result.ok());
    return (await result.json()).data.tasks;
  };
  await go("daily");
  const daily = page.getByRole("region", { name: "Daily priority" });
  await daily.getByRole("heading", { name: "Start here" }).waitFor();
  await daily.getByText(/minutes free for extra study/).waitFor();
  await daily.getByRole("heading", { name: "Other options" }).waitFor();
  assert.ok((await daily.getByRole("button").count()) >= 2);

  await capture("daily");
  await go("plan");
  async function followAlert(name, filter) {
    await go("student-notifications");
    const alert = page.getByRole("article").filter({ hasText: 'Next task: "' + name + '"' });
    await alert.getByRole("button", { name: "View planner", exact: true }).click();
    const checklist = page.getByRole("region", { name: "Study tasks", exact: true });
    await checklist.locator("article:focus").getByText(name, { exact: true }).waitFor();
    assert.equal(await checklist.getByLabel("Study task filter").inputValue(), filter);
  }
  const title = "Recover missed reading " + mode;
  const form = page.locator("form").filter({ has: page.locator("#task-new") });
  const undated = "Unscheduled practice " + mode;
  await form.locator("#task-new").fill(undated);
  await form.locator('input[placeholder="MM/DD/YYYY"]').fill("");
  const pending = saved(rows => rows.some(t => t.title === undated && !t.scheduledFor));
  await form.getByRole("button", { name: "Add study task" }).click();
  await pending;
  await followAlert(undated, "unscheduled");
  await form.locator("#task-new").fill(title);
  await form.getByRole("spinbutton", { name: /Minutes/ }).fill("1");
  await form.locator('input[placeholder="MM/DD/YYYY"]').fill("01/01/2024");
  const first = saved((rows) =>
    rows.some((t) => t.title === title && t.scheduledFor === "2024-01-01"),
  );
  await form.getByRole("button", { name: "Add study task" }).click();
  await first;
  await followAlert(title, "day");

  const panel = page.getByRole("region", { name: "Missed sessions" });
  await panel.getByRole("button", { name: "Preview recovery" }).click();
  const picker = panel.getByRole("combobox", {
    name: "Recovery date for " + title,
    exact: true,
  });
  const proposed = await picker.inputValue();
  assert.ok(proposed > "2024-01-01");
  const alternatives = await picker
    .locator("option:enabled")
    .evaluateAll((opts) => opts.map((opt) => opt.value));
  const alternative = alternatives.find((item) => item && item !== proposed);
  assert.ok(alternative);
  await picker.selectOption(alternative);
  await capture("recovery");
  const original = (await tasks()).find((t) => t.title === title);
  assert.equal(
    original.scheduledFor,
    "2024-01-01",
    "preview must not save any task",
  );
  const moved = saved((rows) =>
    rows.some(
      (t) =>
        t.id === original.id &&
        t.scheduledFor === alternative &&
        t.userScheduled,
    ),
  );
  await panel.getByRole("button", { name: /Apply recovery/ }).click();
  await moved;
  const after = (await tasks()).filter((t) => t.title === title);
  assert.equal(after.length, 1);
  assert.equal(after[0].id, original.id);
  assert.equal(after[0].scheduledFor, alternative);
  await followAlert(title, "day");
  console.log("PASS: S18", mode, "unscheduled, overdue and rescheduled alerts focus the right task");

  await go("plan");
  const pickerPanel = page.locator("details").filter({
    has: page.getByText("Schedule a lesson or revision", { exact: true }),
  });
  await pickerPanel.locator("summary").click();
  const existing = await tasks();
  const lessonPicker = pickerPanel.getByRole("combobox", {
    name: /Choose a lesson/,
  });
  await lessonPicker.waitFor();
  const available = await lessonPicker
    .locator("option")
    .evaluateAll((opts) => opts.map((opt) => opt.value));
  const lesson = available.find(
    (id) =>
      !existing.some(
        (t) => t.studyLink?.kind === "lesson" && t.studyLink.id === id,
      ),
  );
  assert.ok(lesson);
  await lessonPicker.selectOption(lesson);
  const added = saved((rows) =>
    rows.some(
      (t) => t.studyLink?.kind === "lesson" && t.studyLink.id === lesson,
    ),
  );
  await pickerPanel
    .getByRole("button", { name: /Schedule lesson for/ })
    .click();
  await added;
  await pickerPanel.getByText(/Already on your checklist/).waitFor();
  await pickerPanel
    .getByRole("combobox", { name: /Activity/ })
    .selectOption("revision");
  const revisionPicker = pickerPanel.getByRole("combobox", {
    name: /Choose a skill/,
  });
  await revisionPicker.waitFor();
  const ids = await revisionPicker
    .locator("option")
    .evaluateAll((opts) => opts.map((opt) => opt.value));
  const skill = ids.find(
    (id) =>
      !existing.some(
        (t) => t.studyLink?.kind === "revision" && t.studyLink.id === id,
      ),
  );
  assert.ok(skill);
  await revisionPicker.selectOption(skill);
  await capture("revision-schedule");
  const linked = saved((rows) =>
    rows.some(
      (t) => t.studyLink?.kind === "revision" && t.studyLink.id === skill,
    ),
  );
  await pickerPanel
    .getByRole("button", { name: /Schedule revision for/ })
    .click();
  await linked;
  const rows = await tasks();
  const byLink = (kind, id) =>
    rows.find((t) => t.studyLink?.kind === kind && t.studyLink.id === id);
  await go("calendar");
  const agenda = page.getByRole("region", {
    name: "Daily agenda",
    exact: true,
  });
  const lessonCard = agenda
    .getByRole("article")
    .filter({ hasText: byLink("lesson", lesson).title });
  await lessonCard.getByRole("button", { name: "Open lesson" }).waitFor();
  const lessonWrite = page.waitForResponse((response) => {
    const request = response.request();
    return (
      new URL(response.url()).pathname === "/api/workspace" &&
      request.method() === "PUT" &&
      response.ok() &&
      request.postDataJSON().data.lessonResume?.lessonId === lesson
    );
  });
  await lessonCard.getByRole("button", { name: "Open lesson" }).click();
  await page
    .getByRole("heading", {
      name: byLink("lesson", lesson).title.slice("Lesson · ".length),
      exact: true,
    })
    .waitFor();
  await lessonWrite;
  await go("calendar");
  const revisionCard = agenda
    .getByRole("article")
    .filter({ hasText: byLink("revision", skill).title });
  await revisionCard.scrollIntoViewIfNeeded();
  await capture("calendar-linked");
  await revisionCard.getByRole("button", { name: "Start revision" }).click();
  await page.getByText("New-question review", { exact: true }).waitFor();
  assert.equal(await page.locator("#practice-skill").inputValue(), skill);
  console.log(
    "PASS: " +
      mode +
      " daily priority, missed-day preview, manual recovery and linked lesson/revision scheduling",
  );
}
