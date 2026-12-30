// Run on the isolated rehearsal before restoring the prepared snapshot.
// Uses real learner actions. Practice appends a result. The timed check starts
// a new exam at the very end, so never run this against a presentation session.
import { availableWorkspaceModes } from "../../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { login, mode, theme, capture, finish, evidence } from "./browser.mjs";

const button = (root, name) => root.getByRole("button", { name, exact: true });
const main = (page) => page.locator("#workspace-main-content");
const title = "Linear models workshop";
const deadline = "Reading evidence check";
const learner = "Nour Hassan";
const args = process.argv.slice(2).filter((arg) => arg !== "--drill");
const allowed = ["student", "practice", "instructor", "timed"];
assert.ok(
  args.length && args.every((key) => allowed.includes(key)),
  "Select one or more learning checks.",
);
const browser = await chromium.launch();
let step;
async function visit(page, label, id) {
  step = label;
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Quick navigation" });
  await dialog.getByRole("searchbox").fill(label);
  await button(dialog, label).click();
  await dialog.waitFor({ state: "hidden" });
  await page.locator('.role-layout[data-page="' + id + '"]').waitFor();
  await main(page).locator(":is(h2,h3):visible").first().waitFor();
  console.log("Opened", label);
}
async function checkStudent(page, variant) {
  await visit(page, "Assignments", "student-assignments");
  const row = page.locator("[data-assignment-id]").filter({ hasText: title });
  await row.getByText("4/5 correct", { exact: true }).waitFor();
  await button(
    page.locator("[data-assignment-id]").filter({ hasText: deadline }),
    "Open assignment",
  ).waitFor();
  await button(row, "Review answers & feedback").click();
  const card = page
    .locator(".student-classroom-assignment")
    .filter({ hasText: title });
  await card.waitFor();
  const review = page.locator("#student-classroom-review");
  if (!(await review.isVisible()))
    await button(card, "Review answers & feedback").click();
  const note = review.getByText(/Your equation setup is strong/);
  await note.waitFor();
  await note.scrollIntoViewIfNeeded();
  await capture(page, "journey-student-feedback-" + variant);
  await visit(page, "Study Planner", "plan");
  await main(page)
    .getByText("Choose evidence for a claim", { exact: true })
    .first()
    .waitFor();
  await visit(page, "Analytics", "insights");
  await main(page)
    .getByRole("heading", { name: "Performance analytics", exact: true })
    .waitFor();
  await page.locator(".student-analytics .analytics-trend").first().waitFor();
  await capture(page, "journey-analytics-" + variant);
  await visit(page, "SAT Exams", "exams");
  await page.locator(".exam-history-row").first().click();
  await page
    .getByRole("heading", { name: "Your exam results", exact: true })
    .waitFor();
  await capture(page, "journey-exam-results-" + variant);
  const item = page.locator(".exam-review details").first();
  await item.locator("summary").click();
  await item.getByText("Reasoning", { exact: true }).waitFor();
  await button(page, "Back to exam catalog").click();
  await visit(page, "Question Bank", "question-bank");
  const box = main(page);
  await box
    .locator(".bank-library__subject, [data-question-id]")
    .first()
    .waitFor();
  if (await box.locator(".bank-library__subject").first().isVisible()) {
    await box.getByRole("button", { name: /^Math / }).click();
    await box
      .getByRole("button", { name: /^Problem Solving & Data Analysis / })
      .click();
  }
  await box.getByLabel("Difficulty", { exact: true }).selectOption("hard");
  await box.getByLabel("Skill", { exact: true }).selectOption("probability");
  await box.locator("[data-question-id]").first().waitFor();
  assert.equal(
    await box.getByLabel("Skill", { exact: true }).inputValue(),
    "probability",
  );
  await visit(page, "Mistake-to-Mastery", "mistakes");
  await button(page, "Mastery & recovery").click();
  const topics = page.getByRole("region", {
    name: "Mistake-to-Mastery practice verification",
  });
  await button(topics, "In recovery").click();
  await button(topics, "Start fresh-question recovery").first().waitFor();
  await visit(page, "Overview", "dashboard");
  console.log(
    "PASS student",
    variant,
    "graded work, feedback, upcoming activity, planner, analytics, results, bank, recovery",
  );
}
async function checkInstructor(page, variant) {
  await visit(page, "Assignments & Quizzes", "instructor-assignments");
  const item = main(page)
    .locator(".role-operation-assignment")
    .filter({ hasText: title });
  await item.getByText(/3 submissions · 3 enrolled/).waitFor();
  await button(main(page), "Create assignment").click();
  await page.locator("#classroom-activities").waitFor();
  await visit(page, "My Classrooms", "classrooms");
  await button(page, "Manage classroom").first().click();
  await page
    .getByRole("navigation", { name: "Classroom sections" })
    .getByRole("link", { name: /Enrollment/ })
    .click();
  await main(page).getByText(learner, { exact: true }).first().waitFor();
  await visit(page, "Class Analytics", "instructor-analytics");
  const table = page.getByRole("table", { name: "Student results" });
  await table.getByText(learner, { exact: true }).waitFor();
  assert.equal(await table.locator("tbody tr").count(), 3);
  await table.scrollIntoViewIfNeeded();
  await capture(page, "journey-roster-" + variant);
  await page.getByRole("checkbox", { name: "Overdue work only" }).check();
  await page.getByText(/No students match these filters/).waitFor();
  await button(page, "Reset overview").click();
  await table.waitFor();
  await visit(page, "Gradebook", "instructor-gradebook");
  const gradebook = page.locator(".gradebook-shell");
  await gradebook
    .getByRole("combobox", { name: "Activity", exact: true })
    .selectOption({ label: title });
  const row = gradebook.locator("tbody tr").filter({ hasText: learner });
  await row.getByText("4/5", { exact: true }).waitFor();
  await row.getByText("Submitted", { exact: true }).waitFor();
  assert.equal(await gradebook.locator("tbody tr").count(), 3);
  await gradebook.locator("table").scrollIntoViewIfNeeded();
  await capture(page, "journey-gradebook-" + variant);
  const downloaded = page.waitForEvent("download");
  await gradebook.getByRole("link", { name: "Export filtered CSV" }).click();
  assert.equal(await (await downloaded).failure(), null);
  await button(row, "Edit feedback").click();
  const feedback = page.getByRole("textbox", { name: "Feedback to student" });
  await feedback.waitFor();
  assert.match(await feedback.inputValue(), /Your equation setup is strong/);
  await visit(page, "Overview", "dashboard");
  console.log(
    "PASS instructor",
    variant,
    "enrollment, activities, composer, analytics, overdue filter, gradebook CSV and feedback",
  );
}
async function practice(page) {
  const read = async () => {
    const result = await page.request.get("/api/workspace", {
      headers: { "X-SAT-Request": "1" },
    });
    assert.ok(result.ok());
    return (await result.json()).data;
  };
  const before = await read();
  assert.ok(!before.activePractice && !before.activeExam);
  await visit(page, "Practice", "practice");
  await button(page.locator(".practice-builder"), "5 questions").click();
  await button(page, "Start practice session").click();
  const set = page.locator(".practice-session");
  for (let n = 1; n <= 5; n++) {
    await button(set, "Question " + n + ", unanswered").waitFor();
    await set
      .locator("button.option")
      .nth(n % 4)
      .click();
    if (n < 5) await button(set, "Next").click();
  }
  step = "Submit practice";
  await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/workspace" &&
        r.request().method() === "PUT" &&
        r.ok() &&
        r.request().postDataJSON().data.practices.length ===
          before.practices.length + 1,
    ),
    button(set, "Submit answers").click(),
  ]);
  await page
    .getByRole("heading", { name: "Answer-by-answer review", exact: true })
    .waitFor();
  assert.equal(
    await page.locator(".review-item .answer-feedback p").count(),
    5,
  );
  await capture(page, "journey-practice-review");
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".role-student").waitFor();
  const after = await read();
  assert.ok(!after.activePractice);
  assert.equal(after.practices.length, before.practices.length + 1);
  assert.equal(after.practices[0].total, 5);
  assert.equal(after.practices[0].review.length, 5);
  assert.equal(after.tests.length, before.tests.length);
  console.log(
    "PASS saved practice result and reload; practice sets",
    before.practices.length,
    "to",
    after.practices.length,
  );
}
async function timed(page) {
  await visit(page, "SAT Exams", "exams");
  await button(page, "Browse latest SAT exams").click();
  const name = "SAT Studio Practice · Form A";
  await button(
    page.locator(".latest-sat-form-card").filter({ hasText: name }),
    "Open exam",
  ).click();
  await button(page.getByRole("dialog", { name }), "Start Full Exam").click();
  await button(page, "Continue to directions").click();
  await capture(page, "journey-exam-directions");
  await button(page, "Continue to confirmation").click();
  const begin = button(page, "Begin timed exam");
  assert.ok(await begin.isDisabled());
  await page
    .getByRole("checkbox", {
      name: /I understand that the timer starts immediately/,
    })
    .check();
  await begin.click();
  await page.locator(".exam-active-header").waitFor();
  step = "Timed question";
  assert.ok(!(await page.locator(".sidebar").isVisible()));
  await button(page, "Instructions").click();
  await page.getByRole("region", { name: "Exam instructions" }).waitFor();
  await page.keyboard.press("Escape");
  const question = page.locator(
    ".exam-hybrid-answer-area h3 [data-exam-highlight-id]",
  );
  const select = () =>
    question.evaluate((el) => {
      const text = document
        .createTreeWalker(el, NodeFilter.SHOW_TEXT)
        .nextNode();
      const range = document.createRange();
      range.setStart(text, 0);
      range.setEnd(text, Math.min(10, text.length));
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    });
  await select();
  await button(page, "Highlight").click();
  await question.locator("mark").waitFor();
  await select();
  await button(page, "Add note").click();
  await page
    .getByRole("textbox", { name: "Note text" })
    .fill("Check the claim");
  await button(page, "Save note").click();
  await question.locator("[data-exam-note-key]").first().waitFor();
  await page.locator(".exam-question button.option").first().click();
  await button(page, "Next").click();
  await button(page, "Question map").click();
  await page.getByRole("button", { name: /^Question 1, answered/ }).click();
  await page.locator(".exam-question button.option.selected").waitFor();
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".exam-question button.option.selected").waitFor();
  console.log(
    "PASS timed exam, confirmation gate, focus, instructions, annotation, map and reload",
  );
}
try {
  for (const role of ["instructor", "student"]) {
    if (
      !args.includes(role) &&
      !(
        role === "student" &&
        (args.includes("practice") || args.includes("timed"))
      )
    )
      continue;
    step = role + " login";
    const page = await login(browser, role);
    console.log("Ready", role);
    let stats;
    try {
      if (args.includes(role)) {
        for (const variant of availableWorkspaceModes.toReversed()) {
          step = role + " " + variant;
          await mode(page, variant);
          await theme(page, variant === "dynamic" ? "light" : "dark");
          await (role === "student" ? checkStudent : checkInstructor)(
            page,
            variant,
          );
        }
      }
      if (role === "student" && args.includes("practice")) await practice(page);
      if (role === "student" && args.includes("timed")) await timed(page);
    } catch (error) {
      console.error(
        "Current page",
        await page
          .locator(".role-layout")
          .first()
          .getAttribute("data-page", { timeout: 1000 })
          .catch(() => null),
        "alerts",
        await page.getByRole("alert").count(),
        "assignment rows",
        await page.locator("[data-assignment-id]").count(),
        "gradebook rows",
        await page.locator(".gradebook-shell tbody tr").count(),
      );
      throw error;
    } finally {
      stats = await finish(page);
    }
    assert.ok(
      !stats.network.length && !stats.console.length && !stats.external.length,
      "Review unexpected requests or console errors",
    );
    for (const check of args.filter(
      (key) => role === (key === "instructor" ? "instructor" : "student"),
    )) {
      await writeFile(
        join(evidence, "journey-" + check + ".json"),
        JSON.stringify(
          {
            role,
            check,
            passed: true,
            time: new Date().toISOString(),
            ...(check === role && { modes: availableWorkspaceModes.toReversed() }),
            consoleErrors: stats.console.length,
            networkErrors: stats.network.length,
            externalRequests: stats.external.length,
            exceptions: stats.exceptions.length,
          },
          null,
          2,
        ),
      );
    }
  }
} catch (error) {
  console.error("Learning check stopped at", step, error.name);
  // Do not emit locator logs, form values, network bodies or account identifiers.
  console.error(
    String(error.stack)
      .split("\n")
      .filter((line) => line.includes("learning-journey.mjs"))
      .slice(-3)
      .join("\n"),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
