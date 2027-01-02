import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { capture, openDesk } from "./phase4-browser.mjs";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const select = (scope, name) =>
  scope.getByRole("combobox", { name, exact: true });
const reload = (page) => page.reload({ waitUntil: "domcontentloaded" });
const navigate = (page, view) =>
  page.goto("/?view=" + view, { waitUntil: "domcontentloaded" });
const dateBox = (scope, name) =>
  scope
    .locator("label")
    .filter({ hasText: name })
    .locator('input[type="text"]');
const localInput = (page, instant) =>
  page.evaluate((value) => {
    const date = new Date(value);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  }, instant);
const section = async (scope, title) => {
  const summary = scope.locator("summary").filter({ hasText: title });
  const panel = summary.locator("..");
  if ((await panel.getAttribute("open")) === null) await summary.press("Enter");
  return panel;
};

async function post(control, path, action, expected = [200]) {
  const [response] = await Promise.all([
    control
      .page()
      .waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === path &&
          r.request().postDataJSON().action === action,
      ),
    control.click(),
  ]);
  assert.ok(
    expected.includes(response.status()),
    action +
      " " +
      response.status() +
      " " +
      (response.ok() ? "" : await response.text()),
  );
  return response;
}

async function manage(page, name) {
  const card = page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await button(card, "Manage classroom").click();
  const detail = page.getByRole("region", {
    name: "Managed classroom records",
  });
  await detail.getByRole("heading", { name, exact: true }).waitFor();
  return detail;
}

async function attendance({ open, mode, room, ids, iso, now, call }) {
  const page = await open("center", "center-classrooms");
  const path = "/api/center/classrooms/" + room;
  const name = "Phase Four Algebra";
  const date = iso(-24 * (7 + now)).slice(0, 10);
  const detail = await manage(page, name);
  await button(detail, "Attendance").click();
  const student = select(detail, "Student"),
    mark = select(detail, "Attendance status");
  const save = button(detail, "Save attendance");
  await student.selectOption(ids.student);
  await detail.getByLabel("Attendance date", { exact: true }).fill(date);
  await mark.selectOption("present");
  await post(save, path, "attendance");
  await detail.getByText(/Saved attendance.*· present/).waitFor();
  await mark.selectOption("late");
  const reason = detail.getByLabel("Correction reason");
  await reason.fill("First draft");
  await student.selectOption(ids.other);
  await student.selectOption(ids.student);
  assert.equal(await reason.inputValue(), "");
  await mark.selectOption("late");
  await reason.fill("Verified arrival time");
  await post(save, path, "attendance");
  await detail.getByText(/Saved attendance.*· late/).waitFor();
  assert.ok(await save.isDisabled());
  await reload(page);
  await manage(page, name);
  await button(detail, "Attendance").click();
  await student.selectOption(ids.student);
  await detail.getByLabel("Attendance date", { exact: true }).fill(date);
  await detail.getByText(/Saved attendance.*· late/).waitFor();

  const staff = await section(page, "Staff access for this class");
  await select(staff, "Connected staff member").selectOption(ids.peer);
  await staff.locator('input[value="attendance"]').check();
  await post(button(staff, "Assign duties"), path, "staff");
  const peer = await open("peer", "instructor-centers");
  const duties = peer
    .locator("section")
    .filter({
      has: peer.getByRole("heading", { name: "Assigned center duties" }),
    })
    .last();
  const grant = await section(duties, name);
  await post(
    button(grant, "Accept duties"),
    "/api/center/staff",
    "accept-duty",
  );
  const delegated = peer.getByRole("region", {
    name: "Managed classroom records",
  });
  await delegated.getByText("Record attendance", { exact: true }).waitFor();
  assert.equal(await button(delegated, "Enrollment").count(), 0);
  assert.equal(await button(delegated, "Schedule").count(), 0);
  await select(delegated, "Student").selectOption(ids.student);
  await delegated.getByLabel("Attendance date", { exact: true }).fill(date);
  await delegated.getByText(/Saved attendance.*· late/).waitFor();
  const before = (await call("peer", "/api/center/staff")).duties.find(
    (d) => d.id === room,
  );
  await reload(page);
  await manage(page, name);
  await section(page, "Staff access for this class");
  await post(button(staff, "Revoke duties"), path, "staff");
  await reload(peer);
  await peer.getByText("No duties assigned.", { exact: true }).waitFor();
  await call(
    "peer",
    "/api/center/staff",
    {
      action: "attendance",
      roomId: room,
      grantId: before.grantId,
      expectedRevision: before.classroom.revision,
      studentId: ids.student,
      date,
      status: "absent",
      reason: "Stale duty",
    },
    403,
  );
  await peer.close();
  await page.close();
  console.log(
    "PASS",
    mode,
    "C10 correction, reload, attendance-only delegation and revocation",
  );
  return date;
}

async function familyViews({ open, mode, call, ids, assignmentId }, date) {
  const guardian = await open("guardian", "parent-assignments");
  const title = mode + " exit ticket";
  const card = guardian.locator("article").filter({
    has: guardian.getByRole("heading", { name: title, exact: true }),
  });
  const search = guardian.getByLabel("Find an assignment");
  await search.fill("No matching title");
  await guardian.getByText("No assignments match these filters.").waitFor();
  await search.fill(title);
  await card.getByText("Individual extension applied").waitFor();
  await card.getByText(/Released feedback · Practice linear graphs/).waitFor();
  const link = (
    await call("guardian", "/api/consent-links?kind=parent")
  ).links.find((l) => l.id === ids.student);
  const expected = link.assignments.find(
    (a) => a.assignmentId === assignmentId,
  );
  assert.equal(
    await card.locator("time").first().getAttribute("datetime"),
    expected.dueAt,
  );
  assert.match(await card.innerText(), /0 \/ \d+ correct/);
  await guardian.setViewportSize({ width: 768, height: 960 });
  await capture(guardian, mode + "-family");
  const learner = await open("student", "student-parent-access");
  async function toggle(label, enabled) {
    const box = learner.getByRole("checkbox", { name: label, exact: true });
    assert.equal(await box.isChecked(), !enabled);
    await post(box, "/api/consent-links", "sharing");
    await learner
      .locator(".guardian-sharing label")
      .filter({ hasText: label })
      .locator("input:enabled" + (enabled ? ":checked" : ":not(:checked)"))
      .waitFor();
  }
  const scores = "Scores and accuracy",
    assignments = "Assignment titles, deadlines and status";
  await toggle(scores, false);
  await reload(guardian);
  await card.getByText(/Results are private/).waitFor();
  assert.doesNotMatch(
    await card.innerText(),
    /correct|Answer key|Verified arrival time/,
  );
  await toggle(assignments, false);
  await reload(guardian);
  await guardian
    .getByText("Assignment sharing is off", { exact: true })
    .waitFor();
  assert.equal(await card.count(), 0);
  await toggle(assignments, true);
  await toggle(scores, true);
  await navigate(guardian, "parent-calendar");
  await guardian
    .getByText(title + " due", { exact: false })
    .first()
    .waitFor();
  await guardian
    .getByText(/Phase Four Algebra · late/)
    .first()
    .waitFor();
  await toggle("Class attendance", false);
  await reload(guardian);
  await guardian
    .getByText(title + " due", { exact: false })
    .first()
    .waitFor();
  assert.equal(
    await guardian
      .getByRole("heading", { name: "Attendance", exact: true })
      .count(),
    0,
  );
  await toggle("Class attendance", true);
  await navigate(guardian, "parent-notifications");
  const change = guardian
    .locator(".family-insight p")
    .filter({ hasText: date + " · late" });
  await change.first().waitFor();
  assert.equal(await change.count(), 1);
  assert.doesNotMatch(await change.innerText(), /Verified arrival time/);
  await learner.close();
  console.log(
    "PASS",
    mode,
    "P06 and P07 scope withdrawal, extension, released summary and correction",
  );
  return guardian;
}

async function enrollment({ open, mode, ids, call }) {
  // Use an isolated, enrollment-only grant so the race cannot change the teaching fixtures.
  const name = mode + " enrollment lab";
  const { proposal } = await call(
    "center",
    "/api/center/classrooms",
    {
      action: "propose",
      name,
      instructorId: ids.teacher,
      idempotencyKey: randomUUID(),
      description: "Practice roster",
    },
    201,
  );
  await call("teacher", "/api/center/instructor-proposals", {
    action: "approve",
    proposalId: proposal.id,
    scopes: ["enrollment"],
  });
  const path = "/api/center/classrooms/" + proposal.id;
  const initial = (await call("center", path)).classroom;
  await call("center", path, {
    action: "capacity",
    capacity: 1,
    expectedRevision: initial.revision,
  });
  for (const user of ["student", "other"]) {
    const applicant = await open(user, "classrooms");
    await button(
      applicant.locator("[data-student-classrooms-header]"),
      "Join classroom",
    ).click();
    await applicant
      .getByLabel("Classroom join code", { exact: true })
      .fill(initial.code);
    const disclosure = applicant.waitForEvent("dialog");
    const result = await post(
      button(applicant, "Request to join"),
      "/api/classrooms",
      "join",
    );
    assert.match((await disclosure).message(), /attendance/);
    assert.equal((await result.json()).status, "pending");
    await applicant.close();
  }
  const operators = await Promise.all(
    ["student", "other"].map(async (user) => {
      const page = await open("center", "center-classrooms");
      const records = await manage(page, name);
      assert.equal(await button(records, "Attendance").count(), 0);
      const row = records
        .locator("article")
        .filter({ hasText: "Test " + user });
      const approve = button(row, "Approve enrollment");
      await approve.waitFor();
      return { page, approve };
    }),
  );
  const outcomes = await Promise.all(
    operators.map(({ approve }) =>
      post(approve, path, "enrollment", [200, 409]),
    ),
  );
  assert.deepEqual(outcomes.map((r) => r.status()).sort(), [200, 409]);
  const [page, repeat] = operators.map((o) => o.page);
  await repeat.close();
  await reload(page);
  const records = await manage(page, name);
  await records.getByText(/Waiting list/).waitFor();
  assert.ok(await button(records, "Approve enrollment").isDisabled());
  const after = (await call("center", path)).classroom;
  assert.equal(after.members.length, 1);
  assert.equal(after.pendingMembers.length, 1);
  const waiting = after.pendingMembers[0],
    admitted = after.members[0];
  assert.notEqual(waiting.id, admitted.id);
  await records.getByLabel("Classroom seats").fill("2");
  await post(button(records, "Set seat limit"), path, "capacity");
  await records.getByText(/Waiting list/).waitFor({ state: "hidden" });
  const desk = await openDesk(page);
  await select(desk, "Classroom").selectOption(proposal.id);
  const title = "Groups, enrollment and transfers";
  const groups = await section(desk, title);
  await groups.getByText(/1 pending requests/).waitFor();
  const pending = waiting.id + "," + waiting.name;
  await groups
    .getByLabel(/Roster import/)
    .fill(
      [
        waiting.id + ",wrong",
        pending,
        pending,
        admitted.id + "," + admitted.name,
      ].join("\n"),
    );
  for (const type of [
    "Invalid or unconfirmed",
    "Ready",
    "Duplicate",
    "Already enrolled",
  ])
    await groups.getByText("· " + type, { exact: false }).waitFor();
  await post(button(groups, "Offer available seats"), "/api/lessons", "offer");
  await desk.getByText("Saved. Classroom records refreshed.").waitFor();
  await section(desk, title);
  await groups.getByText(/Seat offered until/).waitFor();
  const reserved = (await call("center", path)).classroom;
  assert.ok(reserved.full);
  await call(
    "center",
    path,
    { action: "capacity", capacity: 1, expectedRevision: reserved.revision },
    400,
  );
  const user = waiting.id === ids.student ? "student" : "other";
  const learner = await open(user, "student-assignments", true);
  const studentDesk = learner.locator(".lesson-desk").first();
  await select(studentDesk, "Classroom").selectOption(proposal.id);
  await post(
    button(studentDesk, "Accept offered seat"),
    "/api/lessons",
    "acceptOffer",
  );
  await studentDesk.getByRole("heading", { name: new RegExp(name) }).waitFor();
  await reload(page);
  await manage(page, name);
  await records.getByText("No pending enrollment requests.").waitFor();
  assert.equal((await call("center", path)).classroom.members.length, 2);
  await learner.close();
  await page.close();
  console.log(
    "PASS",
    mode,
    "C07 consent, concurrent final seat, retained request, import classifications and seat acceptance",
  );
}

async function operations(
  { open, mode, ids, room, second, get, assignmentId, iso, now },
  guardian,
) {
  const page = await open("center", "center-calendar", true);
  const desk = page.locator(".lesson-desk").first();
  const branch = select(desk, "Branch"),
    classroom = select(desk, "Classroom");
  await select(desk, "Duty").selectOption("attendance");
  await branch.selectOption({ label: "West campus" });
  assert.equal(await classroom.inputValue(), second);
  assert.equal(await classroom.locator("option").count(), 1);
  await branch.selectOption({ label: "East campus" });
  assert.equal(await classroom.inputValue(), room);
  await desk
    .getByText("2 unique learners · 2 visible memberships", { exact: true })
    .waitFor();
  await desk.getByText(/Today’s register · \d+ unmarked/).waitFor();
  await page.setViewportSize({ width: 390, height: 850 });
  await capture(page, mode + "-branch");
  await select(desk, "Duty").selectOption("enrollment");
  const label = "Groups, enrollment and transfers";
  const groups = await section(desk, label);
  const activity = async () =>
    (await get("student")).tasks.find((a) => a.id === assignmentId);
  const before = await activity();
  const group = mode + " review group";
  const local = (hours) => localInput(page, iso(hours + 30 * now));
  await groups.getByLabel("Group name").fill(group);
  await dateBox(groups, "Group start").fill(await local(335));
  await groups.getByLabel("Capacity", { exact: true }).fill("5");
  await post(button(groups, "Create group"), "/api/lessons", "group");
  await desk.getByText("Saved. Classroom records refreshed.").waitFor();
  await section(desk, label);
  await select(groups, "Student to move").selectOption(ids.student);
  await select(groups, "New group").selectOption({ label: group });
  await groups
    .getByText(/Published tasks and attempts stay assigned/)
    .filter({ hasText: group })
    .waitFor();
  const move = button(groups, "Move learner");
  await move
    .locator("..")
    .getByLabel("Reason for change")
    .fill("Attending later session");
  await post(move, "/api/lessons", "move");
  await reload(page);
  await openDesk(page);
  await section(desk, label);
  await groups
    .locator("p")
    .filter({ hasText: group })
    .filter({ hasText: "1/5" })
    .waitFor();
  const after = await activity();
  assert.equal(after.form, before.form);
  assert.equal(after.state, before.state);
  assert.equal(after.due, before.due);

  const session = mode + " online seminar";
  const plan = await section(desk, "Schedule a lesson or online session");
  await plan.getByLabel("Session name").fill(session);
  const start = await local(325);
  await dateBox(plan, "Local start").fill(start);
  await plan
    .getByLabel("HTTPS meeting link")
    .fill("https://example.test/seminar");
  await post(button(plan, "Schedule and notify"), "/api/lessons", "session");
  const event = desk
    .locator("article")
    .filter({ has: page.getByText(session, { exact: true }) });
  await event.getByRole("link", { name: "Join meeting" }).waitFor();
  await navigate(guardian, "parent-calendar");
  // The AI calendar separates title and room. Require both in the same
  // event and reuse this locator after cancellation in either layout.
  const sharedSeminar = guardian.locator(".family-insight > p, .family-insight .family-date")
    .filter({ hasText: "Phase Four Algebra" }).filter({ hasText: session });
  await sharedSeminar.waitFor();
  const edit = await section(event, "Change this session");
  const change = async (time, status) => {
    await dateBox(edit, "New start").fill(time);
    await edit.getByLabel("Length in minutes").fill("60");
    await post(button(edit, "Change time"), "/api/lessons", "reschedule", [
      status,
    ]);
  };
  const coaching = (await get("center")).events.find(
    (e) => e.title === mode + " coaching",
  );
  const conflict = await localInput(page, coaching.start);
  await change(conflict, 409);
  await desk
    .getByRole("alert")
    .filter({ hasText: /conflict/i })
    .waitFor();
  await button(desk, "Refresh classroom records").click();
  await section(event, "Change this session");
  await change(await local(328), 200);
  await reload(page);
  await openDesk(page);
  await section(event, "Change this session");
  await post(button(edit, "Cancel session"), "/api/lessons", "cancel");
  await event.waitFor({ state: "detached" });
  await reload(guardian);
  await guardian
    .getByText(mode + " coaching", { exact: false })
    .first()
    .waitFor();
  assert.equal(await sharedSeminar.count(), 0);
  await navigate(guardian, "parent-notifications");
  const notices = guardian
    .locator(".family-insight p")
    .filter({ hasText: session });
  for (const kind of [
    "New session",
    "Session time changed",
    "Session cancelled",
  ]) {
    const notice = notices.filter({ hasText: kind });
    await notice.first().waitFor();
    assert.equal(await notice.count(), 1);
  }
  await guardian.close();
  await page.close();
  console.log(
    "PASS",
    mode,
    "C02 C03 C08 C09 and P07 branch scope, group transfer, calendar conflict, reschedule and cancellation",
  );
}

export async function family(ctx) {
  const date = await attendance(ctx);
  const guardian = await familyViews(ctx, date);
  await operations(ctx, guardian);
  await enrollment(ctx);
}
