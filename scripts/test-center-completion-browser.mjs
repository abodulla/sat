/** Browser acceptance for institutional workflows, using isolated loopback accounts only. */
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

export async function runCenterCompletionBrowser({
  base,
  centerCookie,
  instructorCookie,
  studentCookie,
  roomName,
  joinCode,
}) {
  const origin = new URL(base);
  assert.ok(
    ["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname),
    "Institutional browser checks may use isolated loopback servers only.",
  );
  const browser = await chromium.launch({ headless: true });
  const contexts = [],
    pages = [],
    issues = [];
  const artifacts = process.env.SAT_TEST_ARTIFACT_DIR;
  if (artifacts) await mkdir(artifacts, { recursive: true });
  const capture = async (page, name) => {
    if (!artifacts) return;
    if ((page.viewportSize()?.width ?? Infinity) <= 780) {
      const drawer = page.locator("#workspace-navigation.open");
      if (await drawer.count())
        await drawer.getByRole("button", { name: "Close menu", exact: true }).click();
      await page.waitForFunction(
        () => {
          const sidebar = document.getElementById("workspace-navigation");
          return (
            !sidebar ||
            (!sidebar.classList.contains("open") &&
              sidebar.getBoundingClientRect().right <= 0 &&
              !sidebar.getAnimations().some((animation) => animation.playState === "running"))
          );
        },
        null,
        { timeout: 2_000 },
      );
    }
    await page.evaluate(async () => {
      if (document.activeElement instanceof HTMLElement)
        document.activeElement.blur();
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    await page.screenshot({
      path: join(artifacts, name + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  };
  async function openAccount(cookie, destination) {
    assert.match(cookie ?? "", /^sat_session_next=/);
    const [name, value] = cookie.split(";")[0].split("=");
    const context = await browser.newContext({
      baseURL: base,
      viewport: { width: 1440, height: 1000 },
      timezoneId: "Africa/Cairo",
      locale: "ar-EG",
    });
    contexts.push(context);
    await context.addCookies([
      { name, value, url: base, httpOnly: true, sameSite: "Lax" },
    ]);
    const page = await context.newPage();
    pages.push(page);
    page.on("pageerror", (error) => issues.push(error.message));
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page
      .getByRole("button", { name: destination, exact: true })
      .first()
      .waitFor();
    return page;
  }
  async function navigate(page, destination) {
    const menu = page.getByRole("button", {
      name: "Open navigation",
      exact: true,
    });
    if (await menu.isVisible()) await menu.click();
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    if (
      !(await nav
        .getByRole("button", { name: destination, exact: true })
        .isVisible())
    ) {
      for (const group of await nav
        .locator('button[aria-expanded="false"]')
        .all())
        await group.click();
    }
    await nav.getByRole("button", { name: destination, exact: true }).click();
  }
  async function get(page, path, status = 200) {
    const response = await page.context().request.get(path);
    const result = await response.json();
    assert.equal(
      response.status(),
      status,
      path + ": " + JSON.stringify(result),
    );
    return result;
  }
  async function mutation(page, path, action, trigger, status = 200) {
    const responsePromise = page.waitForResponse((response) => {
      if (
        new URL(response.url()).pathname !== path ||
        response.request().method() !== "POST"
      )
        return false;
      try {
        return response.request().postDataJSON()?.action === action;
      } catch {
        return false;
      }
    });
    await trigger();
    const response = await responsePromise;
    const result = await response.json();
    assert.equal(
      response.status(),
      status,
      action + ": " + JSON.stringify(result),
    );
    return result;
  }
  const proposalCard = (page, name) =>
    page
      .locator("article.consent-link-card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const classroomDetails = (page) =>
    page.getByRole("region", { name: "Managed classroom records" });
  const noOverflow = async (page, label) => {
    const widths = await page.evaluate(() => ({
      viewport: innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    assert.ok(
      widths.document <= widths.viewport + 2,
      label + " must fit the viewport: " + JSON.stringify(widths),
    );
  };
  async function downloadText(page, button, filename) {
    const downloadPromise = page.waitForEvent("download");
    await button.click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), filename);
    return readFile(await download.path(), "utf8");
  }

  try {
    const center = await openAccount(centerCookie, "Instructors");
    const instructor = await openAccount(instructorCookie, "My Classrooms");
    const student = await openAccount(studentCookie, "My Classrooms");
    const teacherProfile = (await get(instructor, "/api/auth/me")).user;
    const learnerProfile = (await get(student, "/api/auth/me")).user;
    const centerProfile = (await get(center, "/api/auth/me")).user;

    await navigate(center, "Center Classrooms");
    await center
      .getByRole("heading", { name: "Center-managed classrooms", exact: true })
      .waitFor();
    await proposalCard(center, roomName)
      .getByRole("button", { name: "Manage classroom", exact: true })
      .click();
    let details = classroomDetails(center);
    await details.getByRole("heading", { name: roomName, exact: true }).waitFor();
    await details.locator("h3:focus").waitFor();
    assert.equal(
      (
        await details
          .locator("p")
          .filter({ hasText: "Enrollment code:" })
          .locator("strong")
          .innerText()
      ).trim(),
      joinCode,
    );
    const fixtureProposal = (
      await get(center, "/api/center/classrooms")
    ).proposals.find((item) => item.name === roomName);
    assert.ok(fixtureProposal?.management?.status === "active");
    const path = "/api/center/classrooms/" + fixtureProposal.id;
    const before = (await get(center, path)).classroom;
    const enrolledName = before.members.find(
      (member) => member.id === learnerProfile.id,
    )?.name;
    assert.ok(enrolledName);
    await details.getByText(enrolledName, { exact: true }).waitFor();
    assert.ok(
      before.events.some((event) => event.title === "Managed SAT workshop"),
    );

    // Schedule changes are made in the real management form and checked against saved responses.
    await details
      .getByRole("button", { name: "Schedule", exact: true })
      .click();
    await details.getByText("Managed SAT workshop", { exact: true }).waitFor();
    await details
      .getByLabel("Event title", { exact: true })
      .fill("Browser SAT planning session");
    await details
      .getByLabel("Event description", { exact: true })
      .fill("Browser acceptance fixture schedule");
    const start = await center.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 1);
      date.setHours(14, 0, 0, 0);
      return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16);
    });
    await details
      .getByLabel("Start time (your local time)", { exact: true })
      .fill(start);
    const startTime = details.getByLabel("Start time (your local time)", { exact: true });
    assert.match(await startTime.inputValue(), /^\d{2}\/\d{2}\/\d{4} 2:00 PM$/);
    await startTime.press("Alt+ArrowDown");
    const calendarDialog = center.getByRole("dialog", { name: "Choose a date" });
    assert.equal(await calendarDialog.getByLabel("AM or PM").inputValue(), "PM");
    await calendarDialog.getByRole("button", {name: "Apply"}).click();
    const created = await mutation(center, path, "event", () =>
      details.getByRole("button", { name: "Add event", exact: true }).click(),
    );
    const newEvent = created.classroom.events.find(
      (event) => event.title === "Browser SAT planning session",
    );
    assert.ok(newEvent);
    assert.equal(Date.parse(newEvent.startsAt), await center.evaluate(local => Date.parse(local), start));
    const eventCard = details.locator("article").filter({
      has: center.getByText("Browser SAT planning session", { exact: true }),
    });
    await eventCard
      .getByRole("button", { name: "Edit event", exact: true })
      .click();
    await details
      .getByLabel("Event title", { exact: true })
      .fill("Browser SAT session revised");
    const edited = await mutation(center, path, "event", () =>
      details
        .getByRole("button", { name: "Save event changes", exact: true })
        .click(),
    );
    assert.equal(
      edited.classroom.events.find((event) => event.id === newEvent.id)?.title,
      "Browser SAT session revised",
    );
    center.once("dialog", (dialog) => void dialog.accept());
    const deleted = await mutation(center, path, "event", () =>
      details
        .locator("article")
        .filter({
          has: center.getByText("Browser SAT session revised", { exact: true }),
        })
        .getByRole("button", { name: "Delete event", exact: true })
        .click(),
    );
    assert.equal(
      deleted.classroom.events.some((event) => event.id === newEvent.id),
      false,
    );
    assert.ok(
      deleted.classroom.events.some(
        (event) => event.title === "Managed SAT workshop",
      ),
    );
    console.log(
      "PASS: center browser schedule create, edit and delete preserve the existing workshop.",
    );

    await details
      .getByRole("button", { name: "Attendance", exact: true })
      .click();
    const attendanceDate = before.attendance.find(
      (mark) => mark.studentId === learnerProfile.id,
    )?.date;
    assert.ok(
      attendanceDate,
      "The HTTP fixture must provide attendance for the existing learner.",
    );
    const learner = details.getByRole("combobox", { name: "Student", exact: true });
    const mark = details.getByRole("combobox", { name: "Attendance status", exact: true });
    const saveMark = details.getByRole("button", { name: "Save attendance", exact: true });
    const dateField = details.getByLabel("Attendance date", { exact: true });
    const [year, month, day] = attendanceDate.split("-");
    const attendanceInput = [month, day, year].join("/");
    assert.equal(await learner.inputValue(), "", "Never mark the first learner by default");
    assert.ok(await mark.isDisabled());
    assert.ok(await saveMark.isDisabled());
    await learner.selectOption(learnerProfile.id);
    await dateField.fill(attendanceInput);
    assert.equal(await mark.inputValue(), "present");
    assert.ok(await saveMark.isDisabled(), "The saved status is unchanged");
    await mark.selectOption("absent");
    await dateField.fill("01/01/2020");
    assert.equal(await mark.inputValue(), "", "A draft cannot follow the date selection");
    assert.ok(await saveMark.isDisabled());
    await dateField.fill(attendanceInput);
    assert.equal(await mark.inputValue(), "present");
    await mark.selectOption("late");
    const reason = details.getByLabel("Correction reason", { exact: true });
    assert.equal(await reason.getAttribute("aria-describedby"), "attendance-reason-hint");
    await details.getByText(/Explain the change in 4–300 characters/).waitFor();
    await reason.fill("Arrived after registration");
    await center.setViewportSize({ width: 320, height: 720 });
    await saveMark.scrollIntoViewIfNeeded();
    assert.ok(await center.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
    await capture(center, "center-attendance-correction-320");
    await center.setViewportSize({ width: 1440, height: 900 });
    const recorded = await mutation(center, path, "attendance", () =>
      details
        .getByRole("button", { name: "Save attendance", exact: true })
        .click(),
    );
    assert.equal(
      recorded.classroom.attendance.find(
        (mark) =>
          mark.studentId === learnerProfile.id && mark.date === attendanceDate,
      )?.status,
      "late",
    );
    await details.getByRole("status").filter({ hasText: "· late" }).waitFor();
    assert.ok(await saveMark.isDisabled(), "The saved mark should not be submitted twice");
    assert.doesNotMatch(
      JSON.stringify(recorded),
      /Private instructor attendance note/,
    );
    assert.doesNotMatch(
      await details.innerText(),
      /Private instructor attendance note/,
    );
    await details
      .getByRole("combobox", { name: "Attendance status", exact: true })
      .selectOption("present");
    await details.getByLabel("Correction reason").fill("Registration list checked");
    await mutation(center, path, "attendance", () =>
      details
        .getByRole("button", { name: "Save attendance", exact: true })
        .click(),
    );
    await details.getByRole("status").filter({ hasText: "· present" }).waitFor();
    await capture(center, "center-management-desktop-light");
    await center.setViewportSize({ width: 320, height: 740 });
    await noOverflow(center, "Center attendance narrow");
    await capture(center, "center-attendance-narrow");
    await center.setViewportSize({ width: 1440, height: 1000 });
    await noOverflow(center, "Center management desktop");

    // The exported files must contain real scoped records from this classroom.
    const deadlineResponse = await center.context().request.post(path, {
      headers: { origin: base, "x-sat-request": "1" },
      data: {
        action: "event", eventAction: "create", title: "Shared practice deadline",
        kind: "deadline", startsAt: new Date(Date.now() + 7200000).toISOString(),
        expectedRevision: (await get(center, path)).classroom.revision,
      },
    });
    assert.equal(deadlineResponse.status(), 200);
    const deadline = await deadlineResponse.json();
    assert.ok(deadline.classroom.events.some(event => event.title === "Shared practice deadline"));
    await navigate(center, "Calendar");
    await center
      .getByRole("heading", { name: "Shared classroom calendar", exact: true })
      .waitFor();
    await center
      .getByRole("combobox", { name: "Classroom", exact: true })
      .selectOption(fixtureProposal.id);
    const calendar = await downloadText(
      center,
      center.getByRole("button", { name: "Export calendar", exact: true }),
      "sat-studio-center-calendar.ics",
    );
    assert.match(calendar, /BEGIN:VCALENDAR/);
    assert.match(calendar, /Managed SAT workshop/);
    assert.match(calendar, /Shared practice deadline/);
    await center.getByRole("combobox", { name: "Event type" }).selectOption("sessions");
    await center.getByRole("heading", { name: "Teaching sessions", exact: true }).waitFor();
    const visibleEvents = await center.locator(".center-calendar-row").count();
    assert.ok(visibleEvents > 0);
    await center.getByRole("status").filter({ hasText: new RegExp("^" + visibleEvents + " shared events?$") }).waitFor();
    assert.equal(await center.getByText("Shared practice deadline", { exact: true }).count(), 0);
    const sessions = await downloadText(
      center,
      center.getByRole("button", { name: "Export calendar", exact: true }),
      "sat-studio-center-calendar.ics",
    );
    assert.match(sessions, /Managed SAT workshop/);
    assert.doesNotMatch(sessions, /Shared practice deadline/);
    // Simulate an access refresh without changing the underlying classroom.
    const consentPath = "**/api/consent-links?kind=center";
    await center.route(consentPath, route => route.fulfill({
      json: { kind: "center", view: "outgoing", links: [] },
    }));
    try {
      await center.getByRole("button", { name: "Refresh", exact: true }).click();
      await center.getByRole("alert").filter({ hasText: "no longer shared" }).waitFor();
      const roomFilter = center.getByRole("combobox", { name: "Classroom", exact: true });
      assert.equal(await roomFilter.locator("option:checked").innerText(), "Classroom unavailable");
      assert.equal(await center.getByText("Managed SAT workshop", { exact: true }).count(), 0);
      assert.ok(await center.getByRole("button", { name: "Export calendar", exact: true }).isDisabled());
      await center.getByRole("button", { name: "Reset filters" }).click();
      assert.ok(await roomFilter.evaluate(node => node === document.activeElement));
      assert.equal(await roomFilter.inputValue(), "");
      assert.equal(await center.getByRole("combobox", { name: "Event type" }).inputValue(), "all");
      assert.equal(await center.getByRole("combobox", { name: "Time period" }).inputValue(), "upcoming");
      await center.getByText("No shared classrooms yet.", { exact: true }).waitFor();
    } finally {
      await center.unroute(consentPath);
    }
    await center.getByRole("button", { name: "Refresh", exact: true }).click();
    await center.getByText("Managed SAT workshop", { exact: true }).waitFor();
    await navigate(center, "Reports");
    await center
      .getByRole("heading", { name: "Classroom activity report", exact: true })
      .waitFor();
    const csv = await downloadText(
      center,
      center.getByRole("button", { name: "Export CSV", exact: true }),
      "sat-studio-center-report.csv",
    );
    assert.ok(csv.includes(roomName));
    assert.match(csv, /Attendance marks/);
    assert.ok(
      !csv.includes(learnerProfile.name) && !csv.includes(enrolledName),
      "Aggregate reports must not include learner identities.",
    );
    console.log(
      "PASS: center browser attendance updates and current-permission CSV/ICS exports.",
    );

    // New institutional classes need an independent instructor decision.
    await navigate(center, "Center Classrooms");
    await center.locator("summary").filter({ hasText: "Propose a classroom" }).click();
    const proposedName = "Browser managed disclosure classroom";
    await center
      .getByRole("combobox", { name: "Responsible instructor", exact: true })
      .selectOption(teacherProfile.id);
    await center
      .getByLabel("New classroom name", { exact: true })
      .fill(proposedName);
    await center
      .getByLabel("Classroom description", { exact: true })
      .fill("Explicit classroom and learner consent fixture");
    const proposed = await mutation(
      center,
      "/api/center/classrooms",
      "propose",
      () =>
        center
          .getByRole("button", {
            name: "Propose managed classroom",
            exact: true,
          })
          .click(),
      201,
    );
    assert.equal(proposed.proposal.status, "pending");
    await proposalCard(center, proposedName)
      .getByRole("button", { name: "Withdraw classroom proposal", exact: true })
      .waitFor();
    await navigate(instructor, "Center Invitations");
    await instructor
      .getByRole("heading", {
        name: "Center-managed classroom proposals",
        exact: true,
      })
      .waitFor();
    await proposalCard(instructor, proposedName)
      .getByRole("button", { name: "Approve managed classroom", exact: true })
      .waitFor();
    instructor.once("dialog", (dialog) => void dialog.accept());
    await mutation(
      instructor,
      "/api/center/instructor-proposals",
      "approve",
      () =>
        proposalCard(instructor, proposedName)
          .getByRole("button", {
            name: "Approve managed classroom",
            exact: true,
          })
          .click(),
    );
    await center
      .getByRole("button", { name: "Refresh managed classes", exact: true })
      .click();
    await proposalCard(center, proposedName)
      .getByRole("button", { name: "Manage classroom", exact: true })
      .click();
    details = classroomDetails(center);
    await details
      .getByRole("heading", { name: proposedName, exact: true })
      .waitFor();
    const newCode = (
      await details
        .locator("p")
        .filter({ hasText: "Enrollment code:" })
        .locator("strong")
        .innerText()
    ).trim();
    assert.match(newCode, /^[A-F0-9]{10}$/);
    const newPath = "/api/center/classrooms/" + proposed.proposal.id;

    // Cancellation writes no pending enrollment. Acceptance includes the exact disclosed center.
    await navigate(student, "My Classrooms");
    await student.locator("[data-student-classrooms-header]")
      .getByRole("button", { name: "Join classroom", exact: true }).click();
    await student
      .getByLabel("Classroom join code", { exact: true })
      .fill(newCode);
    const disclosurePromise = student.waitForEvent("dialog");
    const requestClick = student
      .getByRole("button", { name: "Request to join", exact: true })
      .click();
    const disclosureDialog = await disclosurePromise;
    const disclosure = disclosureDialog.message();
    await disclosureDialog.dismiss();
    await requestClick;
    await student.waitForFunction(() =>
      [...document.querySelectorAll("button")].some(
        (button) =>
          button.textContent?.trim() === "Request to join" && !button.disabled,
      ),
    );
    assert.ok(disclosure.includes(centerProfile.name));
    assert.match(disclosure, /attendance/);
    assert.equal(
      (await get(center, newPath)).classroom.pendingMembers.length,
      0,
    );
    student.once("dialog", (dialog) => void dialog.accept());
    const joined = await mutation(student, "/api/classrooms", "join", () =>
      student
        .getByRole("button", { name: "Request to join", exact: true })
        .click(),
    );
    assert.equal(joined.status, "pending");
    await center
      .getByRole("button", { name: "Refresh classroom records", exact: true })
      .click();
    const applicant = details
      .locator("article")
      .filter({ has: center.getByText(learnerProfile.name, { exact: true }) });
    await applicant
      .getByRole("button", { name: "Approve enrollment", exact: true })
      .waitFor();
    center.once("dialog", (dialog) => void dialog.accept());
    const enrolled = await mutation(center, newPath, "enrollment", () =>
      applicant
        .getByRole("button", { name: "Approve enrollment", exact: true })
        .click(),
    );
    assert.equal(enrolled.classroom.members[0]?.id, learnerProfile.id);
    console.log(
      "PASS: center browser instructor proposal approval, student disclosure cancellation/acceptance and enrollment.",
    );

    // Another signed-in device may have saved dark. Establish light before
    // exercising both real theme changes in this session.
    if (await center.locator('.role-layout[data-workspace-theme="dark"]').isVisible()) {
      await center.getByRole("button", {name:"Switch to light mode", exact:true}).click();
      await center.locator('.role-layout[data-workspace-theme="light"]').waitFor();
    }
    // Rendering checks exercise the actual theme toggle and mobile viewport.
    await center
      .getByRole("button", { name: "Switch to dark mode", exact: true })
      .click();
    assert.equal(
      await center
        .locator("[data-workspace-theme]")
        .getAttribute("data-workspace-theme"),
      "dark",
    );
    await capture(center, "center-management-desktop-dark");
    await center.setViewportSize({ width: 390, height: 844 });
    await noOverflow(center, "Center management mobile dark");
    await capture(center, "center-management-mobile-dark");
    await center
      .getByRole("button", { name: "Switch to light mode", exact: true })
      .click();
    await noOverflow(center, "Center management mobile light");
    await capture(center, "center-management-mobile-light");
    await center.setViewportSize({ width: 1440, height: 1000 });

    // Instructor revocation removes center operations, while ordinary teaching and learning survive.
    await instructor
      .getByRole("button", { name: "Refresh proposals", exact: true })
      .click();
    instructor.once("dialog", (dialog) => void dialog.accept());
    await mutation(
      instructor,
      "/api/center/instructor-proposals",
      "set-management",
      () =>
        proposalCard(instructor, proposedName)
          .getByRole("button", {
            name: "Revoke classroom management",
            exact: true,
          })
          .click(),
    );
    const deniedPromise = center.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === newPath &&
        response.request().method() === "GET" &&
        response.status() === 403,
    );
    await center
      .getByRole("button", { name: "Refresh managed classes", exact: true })
      .click();
    await deniedPromise;
    await classroomDetails(center).waitFor({ state: "hidden" });
    await proposalCard(center, proposedName)
      .getByText(/Management access has been revoked/)
      .waitFor();
    assert.equal(
      await proposalCard(center, proposedName)
        .getByRole("button", { name: "Manage classroom", exact: true })
        .count(),
      0,
    );
    assert.equal(
      (await get(instructor, "/api/classrooms/" + proposed.proposal.id)).room
        .role,
      "teacher",
    );
    assert.equal(
      (await get(student, "/api/classrooms/" + proposed.proposal.id)).room.role,
      "student",
    );
    await navigate(instructor, "My Classrooms");
    const teacherRoom = instructor.locator(".hybrid-classroom-card").filter({
      has: instructor.getByRole("heading", {
        name: proposedName,
        exact: true,
      }),
    });
    await teacherRoom
      .getByRole("button", { name: "Manage classroom", exact: true })
      .click();
    await instructor
      .getByRole("heading", { name: proposedName, exact: true })
      .waitFor();
    await student
      .locator("#workspace-main-content")
      .getByRole("button", { name: "Refresh classrooms", exact: true })
      .click();
    const learnerRoom = student.locator(".hybrid-classroom-card").filter({
      has: student.getByRole("heading", { name: proposedName, exact: true }),
    });
    await learnerRoom
      .getByRole("button", { name: "Open classroom", exact: true })
      .click();
    await student
      .getByRole("heading", { name: proposedName, exact: true })
      .waitFor();
    assert.deepEqual(
      issues,
      [],
      "Institutional workflows must not raise uncaught browser errors.",
    );
    console.log(
      "PASS: Chromium center schedule CRUD, attendance, CSV/ICS exports, instructor classroom approval, student disclosure/cancellation, enrollment, revocation, desktop/mobile themes and preserved teaching access.",
    );
  } catch (error) {
    if (artifacts)
      for (const [index, page] of pages.entries())
        await capture(page, "center-failure-" + index).catch(() => {});
    throw error;
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    await browser.close();
  }
}
