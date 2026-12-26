import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { openDesk, capture } from "./phase4-browser.mjs";

export async function overview({
  open,
  mode,
  get,
  ids,
  call,
  iso,
  assignmentId,
  room,
  values,
  storagePrefix,
  family,
}) {
  // Simulate a class deadline three hours ago and a valid extension until tomorrow.
  const key = storagePrefix + "academy-room:" + room;
  const initial = values.get(key);
  const record = JSON.parse(initial);
  const activity = record.assignments.find((a) => a.id === assignmentId);
  activity.dueAt = iso(-3);
  activity.extensions[ids.student] = iso(24);
  const save = () => values.set(key, JSON.stringify(record));
  save();
  try {
    const teacher = await open("teacher", "instructor-lessons", true);
    const counter = teacher.getByRole("button", {
      name: /past-due activities with missing work/,
    });
    const pending = (await family()).assignments.find(
      (a) => a.assignmentId === assignmentId,
    );
    assert.equal(pending.status, "pending");
    assert.equal(pending.dueAt, activity.extensions[ids.student]);
    assert.match(
      await counter.innerText(),
      /^0 /,
      "One learner extended until tomorrow",
    );
    const summary = async () =>
      (await get("teacher")).tasks.find((t) => t.id === assignmentId);
    assert.equal((await summary()).overdue, 0);
    activity.rules.recipients.push(ids.other);
    save();
    assert.equal((await summary()).overdue, 1);
    await teacher.reload({ waitUntil: "domcontentloaded" });
    await openDesk(teacher);
    assert.match(await counter.innerText(), /^1 /);
    await counter.click();
    const filters = teacher.locator(".gradebook-filters select");
    await filters.nth(2).waitFor();
    assert.equal(await filters.nth(1).inputValue(), assignmentId);
    assert.equal(await filters.nth(2).inputValue(), "overdue");
    const rows = teacher.locator(".gradebook-table tbody tr");
    await rows.getByText("Test other", { exact: true }).waitFor();
    assert.equal(await rows.count(), 1);
    await filters.nth(2).selectOption("pending");
    await rows.getByText("Test student", { exact: true }).waitFor();
    assert.equal(await rows.count(), 1);
    await capture(teacher, mode + "-pending-extension");
    // Only simulate historical data here. The live API correctly forbids late uploads.
    record.submissions.push({
      id: randomUUID(),
      studentId: ids.other,
      studentName: "Test other",
      assignmentId,
      submittedAt: iso(-1),
      correct: 0,
      total: 2,
      review: [],
      seconds: 40,
    });
    save();
    const after = await summary();
    assert.equal(after.overdue, 0);
    assert.equal(after.late, 1);
    await teacher.goto("/?view=instructor-lessons", {
      waitUntil: "domcontentloaded",
    });
    await openDesk(teacher);
    assert.match(await counter.innerText(), /^0 /);
    await teacher.getByRole("button", { name: /^1 late submissions/ }).click();
    await rows.getByText("Test other", { exact: true }).waitFor();
    assert.equal(await filters.nth(2).inputValue(), "late");
    assert.equal(await filters.nth(1).inputValue(), assignmentId);
    assert.equal(await rows.count(), 1);
    const reviews = async () => (await call("teacher","/api/dashboard/instructor-review"))
      .rooms.find(r => r.id === room);
    const prior = await reviews();
    assert.ok(prior.awaitingFeedback >= 1);
    activity.rules.decisions = { [ids.other]: "excused" };
    save();
    assert.equal((await summary()).overdue, 0);
    assert.equal((await reviews()).awaitingFeedback, prior.awaitingFeedback - 1);
    record.submissions.pop();
    delete activity.rules.decisions;
    activity.rules.active = { [ids.other]: true };
    save();
    assert.equal((await summary()).overdue, 0);
    delete activity.rules.active;
    save();
    await call("teacher", "/api/classrooms/" + room + "/instructor", {
      action: "extend",
      assignmentId,
      learnerId: ids.other,
      expectedDue: activity.dueAt,
      deadline: iso(20),
    });
    assert.equal((await summary()).overdue, 0);
  } finally {
    values.set(key, initial);
  }
}
