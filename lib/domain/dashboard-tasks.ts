import { isDateKey } from "./study.ts";
import type { StudyTask } from "./types.ts";

export type DashboardTask = {
  task: StudyTask;
  status: "Due today" | "Overdue" | "Complete";
};

/** Today's scheduled work stays visible even when older overdue work exists. */
export function todaysStudyTasks(
  tasks: readonly StudyTask[],
  today: string,
  limit = 4,
): DashboardTask[] {
  if (!isDateKey(today)) throw new Error("Invalid study-plan date.");
  const rank = (task: StudyTask) =>
    task.done ? 2 : task.scheduledFor === today ? 0 : 1;
  return tasks
    .filter(
      (task) =>
        isDateKey(task.scheduledFor) &&
        (task.scheduledFor === today ||
          (!task.done && task.scheduledFor < today)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        a.scheduledFor!.localeCompare(b.scheduledFor!) ||
        a.createdAt.localeCompare(b.createdAt) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, Math.max(0, limit))
    .map((task) => ({
      task,
      status: task.done
        ? "Complete"
        : task.scheduledFor === today
          ? "Due today"
          : "Overdue",
    }));
}
