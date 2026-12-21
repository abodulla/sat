import test from "node:test";
import assert from "node:assert/strict";
import { todaysStudyTasks } from "../lib/domain/dashboard-tasks.ts";
import type { StudyTask } from "../lib/domain/types.ts";

const today = "2026-12-05";
const task = (id: string, scheduledFor?: string, done = false): StudyTask => ({
  id,
  title: id,
  category: "Algebra",
  createdAt: "2026-12-01T12:00:00Z",
  done,
  ...(scheduledFor ? { scheduledFor } : {}),
});

test("today's panel excludes future, unscheduled, and previously completed tasks", () => {
  const tasks = [
    task("future", "2026-12-06"),
    task("unscheduled"),
    task("old-complete", "2026-12-04", true),
    task("today", today),
    task("overdue", "2026-12-04"),
    task("today-complete", today, true),
  ];
  assert.deepEqual(
    todaysStudyTasks(tasks, today).map(({ task, status }) => [task.id, status]),
    [
      ["today", "Due today"],
      ["overdue", "Overdue"],
      ["today-complete", "Complete"],
    ],
  );
  assert.equal(
    tasks[0].id,
    "future",
    "Selecting the dashboard must not reorder stored tasks.",
  );
});

test("a backlog cannot crowd today's scheduled work out of the limited dashboard", () => {
  const tasks = [
    ...Array.from({ length: 6 }, (_, index) =>
      task(`overdue-${index}`, "2026-12-01"),
    ),
    task("today", today),
  ];
  const visible = todaysStudyTasks(tasks, today);
  assert.equal(visible.length, 4);
  assert.equal(visible[0].task.id, "today");
  assert.ok(visible.slice(1).every((item) => item.status === "Overdue"));
});

test("date-only selection crosses year boundaries and rejects invalid schedule dates", () => {
  const tasks = [
    task("old", "2026-12-31"),
    task("new", "2027-01-01"),
    task("invalid", "2026-02-30"),
  ];
  assert.deepEqual(
    todaysStudyTasks(tasks, "2027-01-01").map((item) => item.status),
    ["Due today", "Overdue"],
  );
  assert.throws(() => todaysStudyTasks(tasks, "2026-02-30"), /Invalid/);
});
