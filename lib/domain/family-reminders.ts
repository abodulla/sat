import type { ParentAssignmentSummary } from "./consent-summaries.ts";

/** Only use an already scoped projection. No reminder is cached after revocation. */
export function familyReminders(
  calendar:
    | readonly { day: string; scheduled: number; completed: number }[]
    | undefined,
  assignments:
    | readonly Pick<
        ParentAssignmentSummary,
        "title" | "dueAt" | "status" | "assignmentId" | "roomId"
      >[]
    | undefined,
  now: number,
) {
  const start = new Date(now).toISOString().slice(0, 10);
  const end = new Date(Date.parse(start) + 7 * 86400000).toISOString();
  const tasks = (calendar ?? [])
    .filter(
      (day) =>
        day.day >= start &&
        day.day < end.slice(0, 10) &&
        day.scheduled > day.completed,
    )
    .map((day) => ({ day: day.day, remaining: day.scheduled - day.completed }));
  const deadlines = (assignments ?? [])
    .flatMap((item) => {
      if (item.status !== "pending" || !item.dueAt) return [];
      const due = Date.parse(item.dueAt);
      return due >= now && due < Date.parse(end)
        ? [
            {
              id: item.roomId + ":" + item.assignmentId,
              title: item.title,
              dueAt: item.dueAt,
            },
          ]
        : [];
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  return { tasks, deadlines };
}
