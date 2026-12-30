// Rehearse the freshly prepared family, center and admin paths. Never change
// grants or save a form during this walkthrough. Downloads stay in Chromium's
// temporary context and are deleted immediately after checking their contents.
import { availableWorkspaceModes } from "../../lib/domain/workspace-experience.ts";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  login,
  mode,
  theme,
  capture,
  finish,
  base,
  evidence,
} from "./browser.mjs";
import { root } from "./runtime.mjs";

const button = (page, name) => page.getByRole("button", { name, exact: true });
const heading = (page, name) =>
  page.getByRole("heading", { name, exact: true });
const get = async (page, path, status = 200) => {
  const response = await page.request.get(path, {
    headers: { origin: base, "x-sat-request": "1" },
  });
  assert.equal(response.status(), status, "Unexpected demo API response");
  return response.json();
};
let step;
async function navigate(page, area, label) {
  step = label;
  console.log("Checking", label);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const tab = nav.getByRole("tab", { name: area, exact: true });
  if (await tab.isVisible()) await tab.click();
  if (!(await button(nav, label).isVisible())) {
    for (const closed of await nav
      .locator('button[aria-expanded="false"]')
      .all())
      await closed.click();
  }
  await button(nav, label).click();
  await page
    .locator("#workspace-page-title")
    .filter({ hasText: label })
    .waitFor();
}
async function download(page, label) {
  step = label;
  console.log("Checking", label);
  const control = button(page, label);
  await control.waitFor();
  await control.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  console.log("Ready", label);
  await control.click({ trial: true, timeout: 12000 });
  const [item] = await Promise.all([
    page.waitForEvent("download", { timeout: 30000 }),
    control.click(),
  ]);
  try {
    return await readFile(await item.path(), "utf8");
  } finally {
    await item.delete();
  }
}
async function focus(page, locator, name) {
  await locator.evaluate((el) =>
    el.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await capture(page, name);
}

async function parent(page, variant) {
  step = "Linked learner and weekly progress";
  await page
    .locator(".family-total strong")
    .filter({ hasText: "1,390" })
    .waitFor();
  await heading(page, "Weekly practice for Nour Hassan").waitFor();
  await page
    .locator("blockquote")
    .filter({ hasText: "Strong work on slopes" })
    .waitFor();
  const { links } = await get(page, "/api/consent-links?kind=parent");
  const learner = links.find(
    (link) => link.status === "approved" && link.name === "Nour Hassan",
  );
  assert.ok(learner?.permissions?.assignments && learner.permissions.scores);
  assert.equal(learner.attendance.length, 3);
  assert.equal(learner.progress.latestScore.score, 1390);
  assert.ok(learner.progress.practiceSessions >= 8);
  assert.ok(
    !JSON.stringify(learner).includes("Your equation setup is strong."),
  );
  await get(page, "/api/admin/overview", 403);
  await get(page, "/api/center/classrooms", 403);
  await button(page, "View progress").click();
  await page
    .getByRole("region", { name: "Recorded score history" })
    .getByText(/1390 points/)
    .waitFor();
  await heading(page, "Attendance").waitFor();
  await page
    .getByText(/Algebra & Evidence · late/)
    .first()
    .waitFor();
  const csv = await download(page, "Export progress report");
  assert.ok(
    csv.includes("1390") && !csv.includes("Your equation setup is strong."),
  );
  await navigate(page, "Learning", "Assignment Overview");
  const completed = heading(page, "Linear models workshop");
  const todo = heading(page, "Reading evidence check");
  await todo.waitFor();
  await completed.waitFor();
  await page.getByText("4 / 5 correct (80%)", { exact: true }).waitFor();
  await page.getByText(/Released feedback · Strong work on slopes/).waitFor();
  await page
    .getByRole("combobox", { name: "Submission status", exact: true })
    .selectOption("pending");
  await completed.waitFor({ state: "detached" });
  await todo.waitFor();
  await button(page, "Clear filters").click();
  await completed.waitFor();
  await focus(page, completed, "journey-parent-assignments-" + variant);
  await navigate(page, "Updates", "Study Calendar");
  await page.getByText(/Reading evidence check due/).waitFor();
  await page
    .getByText(/Graphing linear models/)
    .first()
    .waitFor();
  await navigate(page, "Updates", "Notifications");
  await page
    .getByText(/No confirmed gift passes/)
    .first()
    .waitFor();
  await navigate(page, "Family", "My Children");
  await page.getByText(/Students choose whether to share scores/).waitFor();
  return {
    checked:
      "Linked score, weekly activity, attendance, shared feedback, assignment filters, calendar and report",
    practiceSessions: learner.progress.practiceSessions,
    score: learner.progress.latestScore.score,
    attendance: learner.attendance.length,
    denied: ["admin overview", "center classrooms"],
  };
}

async function center(page, variant) {
  step = "Campus capacity";
  const branch = page.getByLabel("Filter by branch", { exact: true });
  await branch.selectOption({ label: "Maadi campus" });
  const { proposals } = await get(page, "/api/center/classrooms");
  const active = proposals.find((p) => p.management?.status === "active");
  assert.ok(active?.connectionApproved);
  const { classroom } = await get(page, "/api/center/classrooms/" + active.id);
  assert.equal(classroom.members.length, 3);
  assert.equal(classroom.attendance.length, 9);
  assert.equal(
    classroom.events.filter((event) => event.venue === "Studio 2 · Maadi")
      .length,
    3,
  );
  assert.ok(
    ["assignments", "submissions", "messages"].every(
      (key) => !(key in classroom),
    ),
  );
  assert.ok(classroom.members.every((member) => !("email" in member)));
  await get(page, "/api/classrooms/" + active.id, 403);
  await get(page, "/api/admin/overview", 403);
  await branch.selectOption("");
  await button(page, "Open classrooms").first().click();
  await button(page, "Manage classroom").click();
  const details = page.getByRole("region", {
    name: "Managed classroom records",
  });
  await heading(details, classroom.name).waitFor();
  await button(details, "Schedule").click();
  await details.getByText("Reading for evidence", { exact: true }).waitFor();
  step = "Attendance correction";
  await button(details, "Attendance").click();
  const learner = classroom.members.find((m) => m.name === "Nour Hassan");
  const select = details.getByRole("combobox", {
    name: "Student",
    exact: true,
  });
  assert.equal(await select.inputValue(), "");
  const save = button(details, "Save attendance");
  assert.ok(await save.isDisabled());
  await select.selectOption(learner.id);
  const [year, month, day] = classroom.attendance
    .find((m) => m.studentId === learner.id && m.status === "late")
    .date.split("-");
  await details
    .getByLabel("Attendance date", { exact: true })
    .fill([month, day, year].join("/"));
  const mark = details.getByRole("combobox", {
    name: "Attendance status",
    exact: true,
  });
  assert.equal(await mark.inputValue(), "late");
  await mark.selectOption("present");
  const reason = details.getByLabel("Correction reason", { exact: true });
  assert.ok(
    await reason.evaluate(
      (el) => el.validity.valueMissing && !el.form.checkValidity(),
    ),
  );
  await reason.fill("Reviewed the entry with the instructor.");
  assert.ok(await reason.evaluate((el) => el.form.checkValidity()));
  assert.ok(await save.isEnabled());
  await focus(page, save, "journey-center-attendance-" + variant);
  await mark.selectOption("late");
  assert.ok(await save.isDisabled());
  await navigate(page, "Planning", "Calendar");
  const workshop = page
    .locator(".center-calendar-row")
    .filter({ hasText: "Graphing linear models" });
  await workshop.waitFor();
  await focus(page, workshop, "journey-center-schedule-" + variant);
  const ics = await download(page, "Export calendar");
  assert.ok(
    ics.includes("BEGIN:VCALENDAR") && ics.includes("Graphing linear models"),
  );
  const rooms = page
    .locator("summary")
    .filter({ hasText: "Rooms and reservations" });
  if (!(await heading(page, "Active and upcoming bookings").isVisible()))
    await rooms.click();
  await heading(page, "Active and upcoming bookings").waitFor();
  // The first session can finish during a rehearsal. Check every linked
  // booking that is still active or upcoming, including both future classes.
  const bookings = classroom.events.filter(
    (e) => e.venue === "Studio 2 · Maadi" && Date.parse(e.endsAt) > Date.now(),
  ).length;
  assert.ok(bookings >= 2);
  assert.equal(
    await page
      .locator(".role-list-item")
      .filter({ hasText: /Studio 2 · Class session/ })
      .count(),
    bookings,
  );
  await navigate(page, "Reports", "Center Performance");
  await page.getByText(/6 present · 1 late · 1 absent · 1 excused/).waitFor();
  await button(page, "View and export report").click();
  const row = page
    .locator(".center-report-table tbody tr")
    .filter({ hasText: "Karim Adel" });
  await row.waitFor();
  const totals = await row.locator("td").allTextContents();
  assert.equal(totals[0], "1");
  assert.equal(totals[1], "3");
  assert.ok(Number(totals[2]) >= 2 && Number(totals[3]) >= 3);
  assert.equal(totals[4], "9");
  const report = await download(page, "Export CSV");
  assert.ok(
    report.includes(classroom.name) && report.includes("Attendance marks"),
  );
  assert.ok(classroom.members.every((m) => !report.includes(m.name)));
  await navigate(page, "People", "Instructors");
  await page
    .locator("summary")
    .filter({ hasText: "Named staff verification" })
    .click();
  await heading(page, /Karim Adel .*pending/).waitFor();
  return {
    checked:
      "Branch selection, enrollment, schedule, correction controls, ICS and aggregate CSV exports, staff review",
    seatsFilled: classroom.members.length,
    attendance: classroom.attendance.length,
    activeOrUpcomingBookings: bookings,
    denied: ["private classroom", "admin overview"],
  };
}

async function admin(page, variant) {
  step = "Local metrics";
  const { services } = await get(page, "/api/admin/overview");
  assert.ok(
    services.storageConnected && services.storageProvider === "local-file-dev",
  );
  assert.ok(
    Number.isInteger(services.localProcessSeconds) &&
      services.localProcessSeconds >= 0,
  );
  assert.equal(services.aiAgentConfigured, false);
  const health = page
    .locator("section.ov-card")
    .filter({ hasText: "Service health" });
  await health.getByText("Local process uptime", { exact: true }).waitFor();
  await health.getByText(/^\d+ min \d+ s$/).waitFor();
  await health
    .locator("dl > div")
    .filter({ hasText: "Last backup" })
    .getByText("Unavailable")
    .waitFor();
  await page.getByText(/Unique users unavailable/).waitFor();
  await page
    .getByRole("region", { name: "Support and case desk" })
    .getByText(/1 open support ticket/)
    .waitFor();
  await focus(page, health, "journey-admin-health-" + variant);
  await navigate(page, "Access", "User Management");
  const { student } = JSON.parse(
    await readFile(join(root, "credentials.json"), "utf8"),
  );
  await page.locator("#admin-email").fill(student.email);
  await button(page, "Find user").click();
  await page.locator("#admin-user-role").waitFor();
  assert.equal(await page.locator("#admin-user-role").inputValue(), "student");
  assert.equal(
    await page.locator("#admin-user-name").inputValue(),
    "Nour Hassan",
  );
  await button(page, "Review staff requests").click();
  await heading(page, "Pending staff approvals").waitFor();
  await navigate(page, "Access", "Role Permissions");
  await heading(page, "Access by role").waitFor();
  await navigate(page, "Overview", "Learning Centers");
  await page.locator("summary").filter({ hasText: "Verify center" }).click();
  await page
    .locator("summary")
    .filter({ hasText: "Named staff verification" })
    .click();
  await heading(page, /Karim Adel .*pending/).waitFor();
  await page
    .getByRole("combobox", { name: "Staff review action", exact: true })
    .waitFor();
  await navigate(page, "Overview", "Content Governance");
  await page.getByText("Total SAT questions", { exact: true }).waitFor();
  await navigate(page, "Access", "Permission Activity");
  await heading(page, "Recent permission changes").waitFor();
  await navigate(page, "Access", "Security Center");
  await heading(page, "Service configuration").waitFor();
  await navigate(page, "System", "Backup & Recovery");
  await heading(page, "Infrastructure disaster recovery").waitFor();
  await navigate(page, "Overview", "Platform Analytics");
  const period = page.getByLabel("Activity period", { exact: true });
  await period.selectOption("7");
  const activity = page.getByRole("region", { name: "Usage events" });
  await activity
    .locator("summary")
    .filter({ hasText: "Daily activity" })
    .click();
  assert.equal(await activity.locator("ol li").count(), 7);
  assert.ok(
    (await get(page, "/api/admin/analytics")).activity.totals.signIns > 0,
  );
  await focus(page, activity, "journey-admin-activity-" + variant);
  return {
    checked:
      "Account lookup, approval and permission views, staff evidence, catalog, activity, recovery and support queues",
    storageProvider: services.storageProvider,
    processUptimeSecondsAtCheck: services.localProcessSeconds,
    metricsUnavailable: ["unique active users", "infrastructure backups"],
  };
}
const journeys = { parent, center, admin };
const browser = await chromium.launch();
try {
  for (const [role, rehearse] of Object.entries(journeys)) {
    if (process.argv.includes("--role") && !process.argv.includes(role))
      continue;
    step = "Login";
    const page = await login(browser, role);
    const checks = {};
    let result;
    try {
      for (const variant of availableWorkspaceModes.toReversed()) {
        console.log("Starting", role, variant);
        step = "Workspace preferences";
        await mode(page, variant);
        await theme(page, variant === "dynamic" ? "light" : "dark");
        checks[variant] = await rehearse(page, variant);
        await navigate(
          page,
          { parent: "Family", center: "People", admin: "Overview" }[role],
          "Overview",
        );
        console.log("PASS", role, variant);
      }
    } finally {
      result = await finish(page);
    }
    assert.ok(
      !result.network.length &&
        !result.console.length &&
        !result.external.length,
    );
    await writeFile(
      join(evidence, "journey-" + role + ".json"),
      JSON.stringify(
        {
          role,
          at: new Date().toISOString(),
          checks,
          exceptions: result.exceptions.length,
          consoleErrors: result.console.length,
          networkErrors: result.network.length,
          externalRequests: result.external.length,
          canceledRequests: result.cancelled ?? 0,
        },
        null,
        2,
      ) + "\n",
    );
  }
} catch (error) {
  // Omit locators, response bodies, credentials and synthetic addresses.
  console.error(
    "Rehearsal failed at",
    step,
    error.name,
    error.stack?.match(/operations-browser\.mjs:\d+/)?.[0],
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
