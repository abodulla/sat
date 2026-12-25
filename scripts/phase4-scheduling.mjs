import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const deskPath = "/api/lessons";
const calendarPath = "/api/academic-calendar";
const roomsPath = "/api/center/rooms";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const field = (scope, name) => scope.locator('[name="' + name + '"]');
async function section(scope, title) {
  const summary = scope.locator("summary").filter({ hasText: title });
  await summary.waitFor();
  const parent = summary.locator("..");
  if ((await parent.getAttribute("open")) === null) {
    await summary.focus();
    assert.ok(await summary.evaluate((e) => document.activeElement === e));
    await summary.press("Enter");
  }
  return parent;
}
async function clickFor(control, path, method = "POST", status = 200) {
  const [response] = await Promise.all([
    control
      .page()
      .waitForResponse(
        (r) =>
          new URL(r.url()).pathname === path && r.request().method() === method,
      ),
    control.click(),
  ]);
  if (response.status() !== status) {
    const detail = await response.json().catch(() => ({}));
    assert.equal(
      response.status(),
      status,
      method + " " + path + " " + (detail.error ?? response.statusText()),
    );
  }
  return response;
}
async function post(scope, name, path = calendarPath, status = 200) {
  const response = await clickFor(button(scope, name), path, "POST", status);
  if (path !== roomsPath) {
    // A successful save replaces the controls, and an error clears stale records.
    const root = scope
      .page()
      .locator(".lesson-desk")
      .filter({
        hasText:
          path === deskPath
            ? "Refresh classroom records"
            : "Refresh availability",
      });
    if (status !== 200) await root.getByRole("alert").waitFor();
    else
      await root
        .getByText(
          path === deskPath
            ? /Saved. Classroom records refreshed/
            : /Updated the academic calendar/,
        )
        .waitFor();
  }
  return response;
}
async function localMinute(page, iso) {
  return page.evaluate((value) => {
    const d = new Date(value);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  }, iso);
}
async function moment(scope, name, iso) {
  await field(scope, name)
    .locator("..")
    .locator('input[type="text"]')
    .fill(await localMinute(scope.page(), iso));
}
async function refresh(scope, path) {
  await clickFor(
    button(
      scope,
      path === deskPath ? "Refresh classroom records" : "Refresh availability",
    ),
    path,
    "GET",
  );
  await scope.locator("fieldset:enabled").first().waitFor();
}
const groupsTitle = "Groups, enrollment and transfers";
const coverageTitle = "Lesson coverage";
const examTitle = "Common assessments and seating";
const programTitle = "Substitute teaching and common exams";

async function memberships(ctx, pages) {
  const { student, first, mode, get } = ctx;
  const center = pages.center.locator(".lesson-desk").first();
  const teacher = pages.teacher.locator(".lesson-desk").first();
  const learner = pages.student.locator(".lesson-desk").first();
  const group = await section(learner, groupsTitle);
  await field(group, "target").selectOption(first.id);
  await group.getByText("Preferred start").waitFor();
  await post(group, "Request switch", deskPath);
  await refresh(teacher, deskPath);
  const decision = await section(teacher, groupsTitle);
  await decision
    .locator("article")
    .filter({ hasText: "Resolve request" })
    .locator('[name="reason"]')
    .fill("Reviewed time with learner");
  await post(decision, "Resolve request", deskPath);
  await refresh(learner, deskPath);
  await (
    await section(learner, groupsTitle)
  )
    .getByText(new RegExp(first.name + ".*Your group"))
    .waitFor();
  const target = (await get("student")).groups.find(
    (g) => g.name === mode + "2",
  );
  await refresh(center, deskPath);
  const proposal = await section(center, groupsTitle);
  await field(proposal, "learner").selectOption(student);
  await field(proposal, "target").selectOption(target.id);
  await field(proposal, "evidence").fill(mode + " placement interview");
  await field(proposal, "missing").fill("Diagnostic results");
  await post(proposal, "Request academic review", deskPath);
  assert.ok(
    (await get("student")).groups
      .find((g) => g.id === first.id)
      .members.includes(student),
  );
  await refresh(teacher, deskPath);
  const review = (await section(teacher, groupsTitle))
    .locator("article")
    .filter({ hasText: mode + " placement interview" });
  await review.filter({ hasText: /Missing.*Diagnostic results/ }).waitFor();
  await field(review, "reason").fill("Confirmed appropriate learning level");
  await post(review, "Record academic decision", deskPath);
  await pages.student.reload();
  const reloaded = await section(
    pages.student,
    "Class updates and group requests",
  );
  await reloaded
    .getByRole("combobox", { name: "Classroom", exact: true })
    .selectOption(ctx.room);
  await (
    await section(reloaded, groupsTitle)
  )
    .getByText(new RegExp(target.name + ".*Your group"))
    .waitFor();
}

async function makeup(ctx, pages, hour) {
  const { mode, iso, file, doIt, get, call, student, url } = ctx;
  const date = iso(-24 * (35 + ctx.now)).slice(0, 10);
  await call("teacher", url + "/attendance", {
    studentId: student,
    date,
    status: "absent",
  });
  const title = mode + " replacement class";
  const session = await doIt("teacher", "session", {
    title,
    start: iso(hour),
    minutes: 45,
    repeat: 1,
    link: "https://example.test/lesson",
    file: file.id,
    confirm: true,
  });
  const lesson = session.events.find((e) => e.title === title);
  const center = pages.center.locator(".lesson-desk").first();
  await refresh(center, deskPath);
  const offer = async (status) => {
    const form = await section(center, "Makeup sessions");
    await field(form, "student").selectOption(student);
    await form.getByPlaceholder("MM/DD/YYYY", { exact: true }).fill(date);
    await field(form, "event").selectOption(lesson.id);
    await field(form, "capacity").fill("1");
    await post(form, "Offer replacement", deskPath, status);
  };
  const release = await ctx.bookConflict(lesson.start);
  await offer(409);
  await center
    .getByRole("alert")
    .filter({ hasText: "Learner unavailable" })
    .waitFor();
  assert.ok(!(await get("student")).replacements.some((m) => m.date === date));
  await release();
  await refresh(center, deskPath);
  await offer(200);
  const learner = pages.student.locator(".lesson-desk").first();
  await refresh(learner, deskPath);
  const article = learner
    .locator("article")
    .filter({ hasText: "Makeup for " + date });
  const clear = await ctx.bookConflict(lesson.start);
  await post(article, "Accept replacement", deskPath, 409);
  await learner
    .getByRole("alert")
    .filter({ hasText: "Learner unavailable" })
    .waitFor();
  assert.equal(
    (await get("student")).replacements.find((m) => m.date === date).accepted,
    false,
  );
  await clear();
  await refresh(learner, deskPath);
  await post(article, "Accept replacement", deskPath);
  await article.filter({ hasText: /Accepted/ }).waitFor();
  assert.equal(await button(article, "Accept replacement").count(), 0);
  assert.equal(
    (await get("student")).replacements.filter(
      (m) => m.date === date && m.accepted,
    ).length,
    1,
  );
  return lesson;
}

async function coverage(ctx, pages, lesson, hour) {
  const { room, east, iso, mode, call, program, shiftCover } = ctx;
  const peer = await section(pages.peer, programTitle);
  const available = await section(peer, coverageTitle);
  const subject = mode + " geometry";
  await field(available, "branch").selectOption(east);
  await field(available, "subject").fill(subject);
  await moment(available, "start", iso(hour - 1));
  await moment(available, "end", iso(hour + 2));
  await field(available, "register").check();
  await post(available, "Offer cover");
  const saved = await section(peer, coverageTitle);
  await saved.locator("form").filter({ hasText: subject }).waitFor();
  const center = await section(pages.center, programTitle);
  const assign = await section(center, coverageTitle);
  await field(assign, "room").selectOption(room);
  await field(assign, "event").selectOption(lesson.id);
  await assign.getByLabel("Require attendance duty").check();
  await assign.getByLabel("Subject", { exact: true }).fill("not offered");
  await assign.getByText(/No eligible and available/).waitFor();
  await assign.getByLabel("Subject", { exact: true }).fill(subject);
  const slot = await field(assign, "slot")
    .locator("option")
    .filter({ hasText: subject })
    .getAttribute("value");
  await field(assign, "slot").selectOption(slot);
  await post(assign, "Assign substitute");
  await refresh(peer, calendarPath);
  const upcoming = await section(peer, coverageTitle);
  await upcoming.locator("article").first().waitFor();
  assert.equal(await upcoming.locator("a[download]").count(), 0);
  assert.equal(await button(upcoming, "Save mark").count(), 0);
  const cover = (await call("peer", program)).view.cover.find(
    (c) => c.from === Date.parse(lesson.start) && c.room === room,
  );
  const shift = (from, until) =>
    shiftCover(cover.id, slot, lesson.id, from, until);
  try {
    await shift(Date.now() - 60000, Date.now() + 240000);
    await refresh(peer, calendarPath);
    const active = await section(peer, coverageTitle);
    const lessonCard = active
      .locator("article")
      .filter({ hasText: lesson.title });
    const file = lessonCard.locator("a[download]");
    const [download] = await Promise.all([
      pages.peer.waitForEvent("download"),
      file.click(),
    ]);
    assert.equal(await download.failure(), null);
    const register = lessonCard
      .locator("form")
      .filter({ hasText: "Test student" });
    const mark = async (status, expected = 200) => {
      await field(register, "status").selectOption(status);
      const reason = field(register, "reason");
      if (await reason.count())
        await reason.fill("Register rechecked with instructor");
      await post(register, "Save mark", calendarPath, expected);
    };
    await mark("present");
    await section(peer, coverageTitle);
    await register.filter({ hasText: "Test student · present" }).waitFor();
    await shift(Date.now() - 120000, Date.now() - 1);
    const href = await file.getAttribute("href");
    // A download anchor bypasses Playwright's page request events. Open the
    // visible stale link in the same authenticated browser to inspect its denial.
    const stale = await ctx.open("peer", "instructor-lessons");
    try {
      const denied = await stale.goto(new URL(href, pages.peer.url()).href);
      assert.equal(denied.status(), 403);
    } finally {
      await stale.close();
    }
    await mark("late", 403);
    await refresh(peer, calendarPath);
    await section(peer, coverageTitle);
    assert.equal(await button(peer, "Save mark").count(), 0);
  } finally {
    await shift(cover.from, cover.until);
  }
  await refresh(center, calendarPath);
  await post(await section(center, coverageTitle), "End cover");
  await refresh(peer, calendarPath);
  await post(
    (await section(peer, coverageTitle))
      .locator("form")
      .filter({ hasText: subject }),
    "Withdraw availability",
  );
  assert.ok(
    !(await call("peer", program)).view.slots.some((s) => s.id === slot),
  );
}

async function reservations(ctx, pages, hour) {
  const { booking, mode, iso, east } = ctx;
  const base = {
    action: "add",
    id: randomUUID(),
    name: mode + " accessible studio",
    location: "East",
    capacity: 8,
    equipment: "Screen, speakers",
    accessible: true,
  };
  const alternative = {
    ...base,
    id: randomUUID(),
    name: mode + " second studio",
  };
  await booking(base);
  await booking(alternative);
  const page = pages.center;
  const rooms = await section(page, "Rooms and reservations");
  await clickFor(button(rooms, "Refresh rooms"), roomsPath, "GET");
  const start = await localMinute(page, iso(hour));
  const end = await localMinute(page, iso(hour + 1));
  const filter = async (scope) => {
    await scope.getByLabel("Location", { exact: true }).fill("Ea");
    await scope.getByLabel("Seats needed").fill("8");
    await scope
      .getByLabel("Required equipment, separated by commas")
      .fill("screen, speakers");
    await scope.getByLabel("Step-free only").check();
    const times = scope.getByPlaceholder("MM/DD/YYYY h:mm AM/PM");
    await times.nth(0).fill(start);
    await times.nth(1).fill(end);
    await scope.getByLabel("Available only").check();
    await scope.getByText(/2 matching rooms/).waitFor();
  };
  await filter(rooms);
  const choose = (scope, name) =>
    scope.locator("article").filter({ hasText: name });
  const selected = choose(rooms, base.name);
  for (const [patch, status] of [
    [{ accessible: false }, 409],
    [{ equipment: "Screen, headphones" }, 409],
    [{ capacity: 7 }, 400],
    [{ location: "East annex" }, 409],
  ]) {
    await booking({ action: "remove", id: base.id });
    await booking({ ...base, ...patch });
    const attempt = await post(selected, "Reserve room", roomsPath, status);
    const requirements = attempt.request().postDataJSON();
    assert.equal(requirements.branchId, east);
    assert.equal(requirements.expectedLocation, base.location);
    assert.equal(requirements.accessible, true);
    assert.equal(requirements.equipment, "screen, speakers");
    assert.equal(requirements.seats, 8);
    assert.ok(
      !(await booking()).bookings.some((b) =>
        [base.id, alternative.id].includes(b.roomId),
      ),
    );
  }
  await booking({ action: "remove", id: base.id });
  await booking(base);
  await clickFor(button(rooms, "Refresh rooms"), roomsPath, "GET");
  const concurrent = await ctx.open("center", "center-calendar");
  const other = await section(concurrent, "Rooms and reservations");
  await filter(other);
  const attempts = await Promise.all(
    [rooms, other].map(async (scope) => {
      const [result] = await Promise.all([
        scope
          .page()
          .waitForResponse(
            (r) =>
              r.url().endsWith(roomsPath) && r.request().method() === "POST",
          ),
        button(choose(scope, alternative.name), "Reserve room").click(),
      ]);
      return result.status();
    }),
  );
  assert.deepEqual(attempts.slice().sort(), [200, 409]);
  await post(choose(rooms, base.name), "Reserve room", roomsPath);
  const active = (await booking()).bookings.filter((b) =>
    [base.id, alternative.id].includes(b.roomId),
  );
  assert.equal(active.length, 2);
  assert.equal(active[0].start, active[1].start);
  await page.reload();
  const saved = await section(page, "Rooms and reservations");
  for (const room of [base, alternative]) {
    const item = saved
      .locator(".role-list-item")
      .filter({ hasText: room.name });
    await post(item, "Cancel booking", roomsPath);
    await item.waitFor({ state: "detached" });
    await post(choose(saved, room.name), "Remove room", roomsPath);
    await choose(saved, room.name).waitFor({ state: "detached" });
  }
  await concurrent.close();
}

async function assessment(ctx, pages, hour) {
  const { mode, iso, room, second, student, venue, get } = ctx;
  const title = mode + " branch assessment";
  const admin = await section(pages.center, programTitle);
  const propose = await section(admin, examTitle);
  await field(propose, "name").fill(title);
  await field(propose, "classes").selectOption([room, second]);
  await field(propose, "section").selectOption("math");
  await field(propose, "count").fill("3");
  await moment(propose, "start", iso(hour));
  await field(propose, "duration").fill("45");
  await moment(propose, "release", iso(hour + 5));
  const response = await post(propose, "Propose for independent review");
  const exam = (await response.json()).view.exams.find((e) => e.name === title);
  const article = async (schedule) => {
    const view = await section(schedule, examTitle);
    const entry = view
      .locator("article")
      .filter({ hasText: title + " · Form " + exam.form });
    await entry.waitFor();
    return entry;
  };
  const schedules = {};
  for (const user of ["teacher", "peer"]) {
    const schedule = await section(pages[user], programTitle);
    schedules[user] = schedule;
    await refresh(schedule, calendarPath);
    const entry = await article(schedule);
    const local = new Date(exam.start).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: user === "peer" ? "America/New_York" : "Africa/Cairo",
    });
    const displayed = (await entry.innerText()).replace(/\s+/g, " ");
    assert.ok(
      displayed.includes(local.replace(/\s+/g, " ")),
      "Incorrect local exam time " + local,
    );
    assert.doesNotMatch(
      await entry.innerText(),
      user === "peer"
        ? /Phase Four Algebra|Test student/
        : /Phase Four Geometry/,
    );
    const preview = await section(entry, "Preview as learner");
    assert.equal(await preview.locator("ol").count(), 3);
    await post(entry, "Approve reviewed form");
    assert.equal(
      await button(await article(schedule), "Approve reviewed form").count(),
      0,
    );
  }
  for (const user of ["teacher", "peer"]) {
    const schedule = schedules[user];
    await refresh(schedule, calendarPath);
    const entry = await article(schedule);
    await entry.getByText(/2 independent approvals/).waitFor();
    if (user === "teacher") {
      await field(entry, "extra").selectOption(student);
      await field(entry, "minutes").fill("10");
    }
    await post(entry, "Consent and assign");
    await (
      await article(schedule)
    )
      .locator("article")
      .filter({ hasText: "Participating" })
      .waitFor();
  }
  const due = async (u) =>
    Date.parse((await get(u)).tasks.find((t) => t.id === exam.id).due);
  assert.equal((await due("student")) - (await due("other")), 600000);
  await refresh(admin, calendarPath);
  const participant = async (schedule) =>
    (await article(schedule))
      .locator("article")
      .filter({ hasText: "Phase Four Algebra" });
  const seating = await participant(admin);
  await field(seating, "venue").selectOption(venue);
  await field(seating, "accessible").selectOption(student);
  await post(seating, "Allocate seats");
  await pages.center.reload();
  const reload = await section(pages.center, programTitle);
  const seats = await participant(reload);
  await seats.getByText(/Seat 1 · Test student/).waitFor();
  await seats.getByText(/Seat 2 · Test other/).waitFor();
  assert.equal(await button(seats, "Allocate seats").count(), 0);
  await post(seats, "Release seats");
  await button(await participant(reload), "Allocate seats").waitFor();
}

export async function scheduling(ctx) {
  const { open, mode, now } = ctx;
  const pages = {
    center: await open("center", "center-calendar", true),
    teacher: await open("teacher", "instructor-lessons", true),
    student: await open("student", "student-assignments", true),
    peer: await open("peer", "instructor-lessons"),
  };
  const hour = 195 + 54 * now;
  await pages.student.setViewportSize({ width: 360, height: 790 });
  await memberships(ctx, pages);
  const lesson = await makeup(ctx, pages, hour);
  console.log(
    "PASS",
    mode,
    "L03 L05 L06 replacement, academic review and group switch",
  );
  await pages.peer.setViewportSize({ width: 768, height: 950 });
  await coverage(ctx, pages, lesson, hour);
  console.log(
    "PASS",
    mode,
    "L01 L02 T11 substitute search, handoff, download, expired register and file denial",
  );
  await reservations(ctx, pages, hour + 21);
  console.log(
    "PASS",
    mode,
    "C03 L04 stale room requirements, concurrent reservations, alternative and cancellation",
  );
  await assessment(ctx, pages, hour + 35);
  console.log(
    "PASS",
    mode,
    "C13 L07 L08 cross-zone exam approvals, accommodations, seating and release",
  );
}
