import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openDesk, capture } from "./phase4-browser.mjs";

const button = (area, name) => area.getByRole("button", { name, exact: true });
const form = (area, name) =>
  area.locator("form").filter({ has: button(area.page(), name) });
const show = async (area, text) => {
  const summary = area.locator("summary").filter({ hasText: text });
  if (!(await summary.evaluate((node) => node.parentElement.open)))
    await summary.press("Enter");
};
const activity = (desk, title) =>
  desk.locator("article").filter({ hasText: title });
const dateTime = (area, iso) =>
  area.getByPlaceholder("MM/DD/YYYY h:mm AM/PM").first().fill(iso.slice(0, 16));

async function post(area, label, path, status = 200) {
  const page = area.page();
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === path && r.request().method() === "POST",
    ),
    button(area, label).click(),
  ]);
  const body = await response.json();
  assert.equal(
    response.status(),
    status,
    label + " · " + (body.error || response.status()),
  );
  return body;
}

async function command(area, label) {
  await post(area, label, "/api/lessons");
  await area
    .page()
    .getByText("Saved. Classroom records refreshed.", { exact: true })
    .waitFor();
}

async function reopen(page, view) {
  await page.goto("/?view=" + view, { waitUntil: "domcontentloaded" });
  await page.locator('.role-layout[data-page="' + view + '"]').waitFor();
  return openDesk(page);
}

// All calendars use the browser's own local zone. Keep these fixture dates
// distinct from the absence, substitute and common-exam integration cases.
export async function teaching(ctx) {
  const { mode, now, open, iso, url, file, ids, exam, get } = ctx;
  const teacherView = "instructor-lessons",
    learnerView = "student-assignments";
  const teacher = await open("teacher", teacherView, true);
  const desk = teacher.locator(".lesson-desk");
  const title = mode + " paired reading quiz";
  const session = mode + " live workshop";
  const notice = mode + " reading bulletin";
  const note = mode + " instructor only";
  const feedback = mode + " revisit the claim";
  const summary = mode + " family progress";
  const reviewTools = () => show(desk, "Review, feedback and corrections");
  const selectReview = async (id) => {
    await reviewTools();
    await desk.locator('select[name="review"]').selectOption(id);
  };

  // I12. Toggle an existing pin, leave it pinned, and verify immediate
  // versus scheduled delivery in a separate authenticated learner context.
  for (const pinned of [false, true]) {
    await show(desk, "Materials and communication");
    await desk.locator('select[name="file"]').last().selectOption(file.id);
    await command(desk, "Pin or unpin");
    assert.equal(
      (await get("student")).pins.some((f) => f.id === file.id),
      pinned,
    );
  }
  for (const later of [true, false]) {
    await show(desk, "Materials and communication");
    const panel = form(desk, "Publish class notice");
    await panel
      .locator('[name="title"]')
      .fill(notice + (later ? " scheduled" : ""));
    await panel
      .locator('[name="text"]')
      .fill(later ? "Read later" : "Read the workshop file.");
    if (later) await dateTime(panel, iso(400));
    await command(panel, "Publish class notice");
  }
  await show(desk, "Materials and communication");
  const update = form(desk, "Send guardian update");
  await update.locator("select").selectOption(ids.student);
  await update.locator('[name="title"]').fill(mode + " family note");
  await update.locator('[name="text"]').fill("Please read together.");
  await command(update, "Send guardian update");

  // I10. Geometry Lab shapes are also driven in browserChecks.
  await show(desk, "Schedule a lesson");
  const schedule = form(desk, "Schedule and notify");
  await schedule.locator('[name="title"]').fill(session);
  await schedule.locator('[name="file"]').selectOption(file.id);
  await dateTime(schedule, iso(310 + 40 * now));
  await schedule.locator('[name="link"]').fill("https://example.test/workshop");
  await schedule.locator('[name="question"]').fill("Ready to read?");
  await command(schedule, "Schedule and notify");
  const student = await open("student", learnerView, true);
  const updates = student.locator(".lesson-desk");
  await updates.getByText(notice, { exact: true }).waitFor();
  assert.doesNotMatch(await updates.innerText(), /Read later|family note/);
  const meet = activity(updates, session);
  assert.equal(
    await meet.getByRole("link", { name: "Join meeting" }).getAttribute("href"),
    "https://example.test/workshop",
  );
  await meet.getByRole("link", { name: file.name }).waitFor();
  await meet.locator("select").selectOption("Unsure");
  await command(meet, "Submit poll");
  await meet.getByText("Response received").waitFor();
  assert.equal(await button(meet, "Submit poll").count(), 0);
  await reopen(teacher, teacherView);
  const meeting = activity(desk, session);
  await meeting.getByText(/Unsure 1/).waitFor();
  await show(meeting, "Change this session");
  await command(meeting, "Cancel session");
  await reopen(student, learnerView);
  assert.equal(await meet.count(), 0);
  await updates
    .getByText(/Session cancelled/)
    .first()
    .waitFor();

  // I08, I09, T02, T04, T05 and T12. Re-preview with changed timing.
  const exit = (await get("teacher")).tasks.find(
    (a) => a.id === ctx.assignmentId,
  );
  assert.deepEqual(exit.members, [ids.student]);
  await ctx.call(
    "teacher",
    url + "/instructor",
    {
      action: "extend",
      assignmentId: ctx.assignmentId,
      learnerId: ids.other,
      expectedDue: exit.due,
      deadline: iso(60),
    },
    400,
  );
  await reviewTools();
  await desk
    .getByText(
      new RegExp(
        "Exit ticket .*" + mode + " exit ticket .*1 submitted .*0 missing",
      ),
    )
    .waitFor();
  assert.equal(
    await button(
      activity(updates, mode + " exit ticket"),
      "Start another attempt",
    ).count(),
    0,
  );
  await button(desk, "Resume assignment draft").click();
  const composer = teacher.locator("#classroom-composer");
  await composer.getByLabel("Title", { exact: true }).fill(title);
  await composer
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("quiz");
  await composer
    .getByRole("combobox", { name: "Section", exact: true })
    .selectOption("rw");
  await composer.getByLabel("Questions", { exact: true }).fill("2");
  await composer.getByLabel("Time limit (minutes)").fill("10");
  await dateTime(composer, new Date(exam.start).toISOString());
  await composer.getByLabel(/hold answer reviews/).check();
  await composer.getByLabel(/I confirm these questions/).check();
  await composer.getByLabel(/Choose recipients/).check();
  await composer.getByLabel("Entire current class").uncheck();
  await show(composer, "Groups and individuals");
  const groups = composer
    .locator("details")
    .filter({ hasText: "Groups and individuals" });
  await groups.getByLabel(mode + "2", { exact: true }).check();
  await groups.getByLabel("Test student", { exact: true }).check();
  await groups.getByLabel("Test other", { exact: true }).check();
  await show(composer, "Extra time");
  const extra = composer
    .locator("details")
    .filter({ hasText: "Additional minutes" });
  await extra.getByLabel("Additional minutes").fill("5");
  await extra.getByLabel("Test student", { exact: true }).check();
  await composer.getByLabel("Attempts", { exact: true }).fill("2");
  await composer.getByLabel(/Two reviewed forms/).check();
  await composer.getByText(/2 unique recipients · 2 attempt/).waitFor();
  await composer.getByText(/Test student · 15 min/).waitFor();
  const preview = composer.getByRole("region", { name: "Learner preview" });
  const publish = url + "/assignments";
  await post(composer, "Review delivery", publish);
  const warning = preview.getByText(/Workload warning · 2 recipients/);
  await warning.waitFor();
  await warning.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  assert.ok(!(await preview.innerText()).includes(exam.name));
  await capture(teacher, mode + "-teaching-warning");
  await dateTime(composer, iso(240 + 48 * now));
  await preview.waitFor({ state: "hidden" });
  const proposed = await post(composer, "Review delivery", publish);
  await preview.getByText("No overlapping deadlines found.").waitFor();
  assert.equal(await preview.locator("article").count(), 4);
  assert.equal(new Set(proposed.forms.flat().map((q) => q.id)).size, 4);
  assert.doesNotMatch(
    JSON.stringify(proposed.forms),
    /"correct"|"explanation"/,
  );
  assert.ok(!(await get("student")).tasks.some((a) => a.title === title));
  await composer.getByLabel(/I reviewed the forms/).check();
  const { id } = await post(composer, "Publish to recipients", publish, 201);
  const published = teacher.locator("#classroom-assignment-" + id);
  await post(published, "Preview as a Student", url + "/instructor");
  await published.getByRole("region", { name: "Student preview" }).waitFor();
  await show(published, "Extend deadline");
  await published.locator("select").selectOption(ids.student);
  await dateTime(published, iso(250 + 48 * now));
  await post(published, "Confirm extension", url + "/instructor");
  await published.getByText("Deadline extended.").waitFor();
  const mine = (await get("student")).tasks.filter((a) => a.id === id);
  const other = (await get("other")).tasks.find((a) => a.id === id);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].state, "pending");
  assert.notEqual(mine[0].form, other.form);
  assert.ok(Date.parse(mine[0].due) > Date.parse(other.due));

  // S14 and I09. Interrupt a save, recover it and reopen a timed attempt.
  const tile = activity(updates, title);
  const start = async () => {
    await tile.getByText(title, { exact: true }).waitFor();
    assert.equal(await tile.count(), 1);
    assert.match(await tile.innerText(), new RegExp("Form " + mine[0].form));
    await button(tile, "Open activity").click();
    const data = await post(
      student.locator("#student-classroom-activity-" + id),
      "Start quiz",
      url + "/attempt",
    );
    assert.equal(data.assignment.durationMinutes, 15);
    assert.deepEqual(
      data.questions.map((q) => q.id),
      proposed.forms[mine[0].form === "A" ? 0 : 1].map((q) => q.id),
    );
    await student.locator(".academy-clock").waitFor();
    return data;
  };
  await reopen(student, learnerView);
  const first = await start();
  const choice = student.locator(".academy-question .option").first();
  await student.context().setOffline(true);
  try {
    await choice.click();
    await button(student, "Retry unsaved answers").waitFor();
  } finally {
    await student.context().setOffline(false);
  }
  await button(student, "Retry unsaved answers").click();
  await student.getByText("Answer changes confirmed").waitFor();
  await reopen(student, learnerView);
  await tile.getByText(/saved/).waitFor();
  const recovered = await start();
  assert.equal(recovered.answers[first.questions[0].id], 0);
  assert.equal(recovered.startedAt, first.startedAt);
  await student.locator(".academy-question .option.selected").waitFor();
  await post(student.locator("main"), "Submit answers", url + "/attempt");
  await student.getByText(/instructor has held the answer review/).waitFor();
  await reopen(student, learnerView);
  await command(tile, "Start another attempt");
  const retry = await start();
  assert.notEqual(retry.round, first.round);
  const { submission } = await post(
    student.locator("main"),
    "Submit answers",
    url + "/attempt",
  );
  await student.getByText(/instructor has held the answer review/).waitFor();
  await reopen(student, learnerView);
  assert.equal(await button(tile, "Start another attempt").count(), 0);
  assert.equal(submission.review.length, 0);
  console.log("PASS Chromium", mode, "S14 I08 I09 I10 I12 T02 T04 T05 T12");

  // I13 and T07. A template may contain user-authored Arabic. Neither
  // a draft nor the instructor's own note is a learner or family message.
  await reopen(teacher, teacherView);
  for (const [lang, text] of [
    ["English", "Test student, " + feedback],
    ["Arabic", "راجع الدليل قبل الإجابة"],
  ]) {
    await reviewTools();
    const template = form(desk, "Save reusable template");
    await template.locator("select").selectOption(lang);
    await template.locator("textarea").fill(text);
    await command(template, "Save reusable template");
  }
  await selectReview(submission.id);
  const options = desk.locator('select[name="template"] option');
  const english = options.filter({ hasText: feedback });
  assert.match(await english.innerText(), /\[learner\]/);
  assert.equal(
    await options.filter({ hasText: "راجع الدليل قبل الإجابة" }).count(),
    now + 1,
  );
  await desk
    .locator('select[name="template"]')
    .selectOption(await english.getAttribute("value"));
  await command(desk, "Save private draft");
  await selectReview(submission.id);
  await desk.getByText("Release answer reviews first.").waitFor();
  assert.ok((await desk.locator("blockquote").innerText()).includes(feedback));
  assert.equal(await button(desk, "Release feedback").count(), 0);
  await button(tile, "Open activity").click();
  const studentReview = student.locator("#student-classroom-review");
  await studentReview.getByText(/instructor has held/).waitFor();
  assert.ok(!(await studentReview.innerText()).includes(feedback));
  await button(desk, "Resume assignment draft").click();
  await post(published, "Release answer reviews", url + "/instructor");
  await published.getByText("Answer reviews released.").waitFor();
  const nav = teacher.locator(".room-nav");
  await nav.getByText("Gradebook").click();
  const feedbackPanel = teacher.locator("#classroom-feedback-" + submission.id);
  await post(feedbackPanel, "Open private note", url + "/instructor");
  await feedbackPanel.getByLabel("Private instructor note").fill(note);
  await post(feedbackPanel, "Save private note", url + "/instructor");
  await feedbackPanel.getByText("Private note saved.").waitFor();
  await reopen(teacher, teacherView);
  await selectReview(submission.id);
  await desk.locator('input[name="summary"]').fill(summary);
  await command(desk, "Release feedback");
  await reopen(student, learnerView);
  await button(tile, "Open activity").click();
  await studentReview.getByText(new RegExp(feedback)).waitFor();
  assert.equal(await studentReview.locator("article").count(), 2);
  assert.ok(!(await studentReview.innerText()).includes(note));
  const guardian = await open("guardian", "parent-assignments");
  await guardian.getByText(new RegExp(summary)).first().waitFor();
  const parentText = await guardian.locator("main").innerText();
  assert.ok(!parentText.includes(feedback) && !parentText.includes(note));

  // I14. Regrade a key, review the history, then report a real zero
  // alongside another learner's missing, excused and incomplete states.
  await selectReview(submission.id);
  await desk.locator('select[name="key"]').selectOption({ index: 1 });
  const regrade = form(desk, "Apply revised key");
  await regrade.locator("select").selectOption("1");
  await regrade.locator('input[name="reason"]').fill("Reviewed the key");
  await command(regrade, "Apply revised key");
  await show(desk, "Adjustment history");
  await desk
    .getByText(/Key revision .*Reviewed the key/)
    .filter({ hasText: submission.id })
    .waitFor();
  await selectReview(submission.id);
  const score = form(desk, "Adjust score");
  await score.locator('[name="correct"]').fill("0");
  await score.locator('[name="reason"]').fill("Verified zero grade");
  await command(score, "Adjust score");
  for (const state of ["missing", "excused", "incomplete"]) {
    await reviewTools();
    const decision = form(desk, "Record decision");
    await decision.locator('[name="assignment"]').selectOption(id);
    await decision.locator('[name="student"]').selectOption(ids.other);
    await decision.locator('[name="state"]').selectOption(state);
    await decision.locator('[name="reason"]').fill("Instructor review");
    await command(decision, "Record decision");
    assert.equal(
      (await get("other")).tasks.find((x) => x.id === id).state,
      state,
    );
  }
  await button(desk, "Resume assignment draft").click();
  await nav.getByText("Gradebook").click();
  await post(feedbackPanel, "Open private note", url + "/instructor");
  assert.equal(
    await feedbackPanel.getByLabel("Private instructor note").inputValue(),
    note,
  );
  const filters = teacher.locator(".gradebook-filters select");
  await filters.nth(1).selectOption(id);
  const results = teacher.locator(".gradebook-table tbody");
  await results.getByText("Incomplete").waitFor();
  // The responsive cell also contains the label "Result". Check the exact
  // zero in the selected assignment's student row, then verify its CSV below.
  const resultCell = results.locator("tr")
    .filter({ has: teacher.getByText("Test student", { exact: true }) })
    .filter({ hasText: title }).locator("td").nth(3);
  await resultCell.waitFor();
  assert.match((await resultCell.innerText()).trim(), /^(?:Result\s*)?0\/2$/i);
  await filters.nth(2).selectOption("submitted");
  await filters.nth(3).selectOption("provided");
  assert.equal(await results.locator("tr").count(), 1);
  await results.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await capture(teacher, mode + "-gradebook");
  const [download] = await Promise.all([
    teacher.waitForEvent("download"),
    teacher.locator(".gradebook-export").click(),
  ]);
  const csv = await readFile(await download.path(), "utf8");
  assert.ok(csv.includes('"Test student","' + title + '","submitted","0","2"'));
  assert.doesNotMatch(csv, /Test other|instructor only/);

  // I11. Correct the register on its own date and re-read it from storage.
  await nav.getByText("Calendar").click();
  const register = teacher.locator(".classroom-attendance");
  const row = register.getByRole("group", {
    name: "Attendance for Test student",
    exact: true,
  });
  const date = iso(-24 * (15 + now)).slice(0, 10);
  const privateMark = mode + " attendance note";
  await register.getByLabel("Attendance date").fill(date);
  assert.equal(await row.locator('[aria-pressed="true"]').count(), 0);
  await post(row, "Present", url + "/attendance");
  await register.getByLabel(/Correction reason/).waitFor();
  await ctx.call("teacher", url + "/attendance", {
    studentId: ids.student,
    date,
    status: "present",
    note: privateMark,
  });
  await post(row, "Late", url + "/attendance", 400);
  assert.equal(
    await button(row, "Present").getAttribute("aria-pressed"),
    "true",
  );
  await register.getByLabel(/Correction reason/).fill("Reviewed sign in time");
  await post(row, "Late", url + "/attendance");
  await row.locator(".active.late").waitFor();
  await reopen(teacher, teacherView);
  await desk.locator(".lesson-grid button").nth(1).click();
  await register.getByLabel("Attendance date").fill(date);
  await row.locator(".active.late").waitFor();
  await register.getByText(new RegExp(privateMark)).waitFor();
  assert.ok(
    !JSON.stringify((await ctx.call("student", url)).room.attendance).includes(
      privateMark,
    ),
  );
  await row.evaluate((node) =>
    node.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await capture(teacher, mode + "-attendance-correction");
  console.log("PASS Chromium", mode, "I11 I13 I14 T07");

  // T05. Publish a one-question ticket to just one learner, take it once,
  // and check both the learner controls and the updated instructor totals.
  const ticket = mode + " closing poll";
  await reopen(teacher, teacherView);
  await button(desk, "Resume assignment draft").click();
  await composer.getByLabel("Title", { exact: true }).fill(ticket);
  await composer
    .getByRole("combobox", { name: "Type", exact: true })
    .selectOption("quiz");
  await composer
    .getByRole("combobox", { name: "Section", exact: true })
    .selectOption("rw");
  await composer.getByLabel("Questions", { exact: true }).fill("1");
  await composer.getByLabel(/I confirm these questions/).check();
  await composer.getByLabel(/Choose recipients/).check();
  await composer.getByLabel("Entire current class").uncheck();
  await show(composer, "Groups and individuals");
  await groups.getByLabel("Test student", { exact: true }).check();
  await composer.getByLabel(/Exit ticket · one response/).check();
  assert.ok(
    await composer.getByLabel("Attempts", { exact: true }).isDisabled(),
  );
  await post(composer, "Review delivery", publish);
  await composer.getByLabel(/I reviewed the forms/).check();
  const ticketId = (await post(composer, "Publish to recipients", publish, 201))
    .id;
  await teacher.locator("#classroom-assignment-" + ticketId).waitFor();
  assert.ok(!(await get("other")).tasks.some((a) => a.id === ticketId));
  await reopen(student, learnerView);
  const poll = activity(updates, ticket);
  await button(poll, "Open activity").click();
  await post(
    student.locator("#student-classroom-activity-" + ticketId),
    "Start quiz",
    url + "/attempt",
  );
  await choice.click();
  await student.getByText("Answer changes confirmed").waitFor();
  await post(student.locator("main"), "Submit answers", url + "/attempt");
  await studentReview.waitFor();
  await reopen(student, learnerView);
  await poll.getByText(/submitted/).waitFor();
  assert.equal(await button(poll, "Start another attempt").count(), 0);
  await reopen(teacher, teacherView);
  await reviewTools();
  await desk
    .getByText(
      new RegExp("Exit ticket .*" + ticket + " .*1 submitted .*0 missing"),
    )
    .waitFor();
  console.log(
    "PASS Chromium",
    mode,
    "T05 publication, single response and totals",
  );
}
