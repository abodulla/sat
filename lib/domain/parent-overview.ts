import type { ConsentLink } from "../../features/connections/types";
import type { Office } from "./family-meetings";

// Keep the distinguishing text at the start of narrow native selects.
export function learnerLabels(connected: ConsentLink[]) {
  const counts = new Map<string, number>();
  for (const { name } of connected) {
    const key = name?.trim().toLowerCase();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return connected.map(({ name, email }) => {
    const label = name?.trim();
    if (!label) return email;
    return counts.get(label.toLowerCase()) === 1 ? label : `${email} · ${label}`;
  });
}

// A different guardian, learner, grant generation or expiring scope invalidates
// in-flight detail requests and the assistant, even when only one grant changed.
export function familyOverviewScope(
  accountId: string | null,
  child?: ConsentLink,
) {
  return JSON.stringify([
    accountId,
    child?.id,
    child?.status,
    child?.requestedAt,
    child?.updatedAt,
    child?.permissions,
    child?.expires,
  ]);
}

/** Use only the current consent projection, independently for each grant. */
export function learnerSummary(learner?: ConsentLink) {
  const child = learner?.status === "approved" ? learner : undefined;
  const allowed = child?.permissions;
  const progress = child?.progress;
  const latest = allowed?.scores ? progress?.latestScore : undefined;
  const previous = allowed?.scores ? progress?.scoreHistory?.[1] : undefined;
  const assignments =
    allowed?.assignments && child?.shareAssignments
      ? child.assignments
      : undefined;
  const completed = assignments?.filter(
    (item) => item.status === "submitted" || item.status === "late",
  );
  const note = completed
    ?.filter((item) => item.summary && item.submittedAt)
    .sort((a, b) => Date.parse(b.submittedAt!) - Date.parse(a.submittedAt!))[0];
  const attendance = allowed?.attendance ? child?.attendance : undefined;
  return {
    latest,
    change: latest && previous ? latest.score - previous.score : undefined,
    target: allowed?.scores ? progress?.target : undefined,
    activity: allowed?.activity ? progress?.practiceWeek : undefined,
    assignments,
    completed,
    note,
    attendance,
    calendar: allowed?.calendar ? progress?.calendar : undefined,
    dates: allowed?.calendar ? child?.classDates : undefined,
    meetings: Boolean(allowed?.calendar && allowed.assignments),
  };
}

type AgendaItem = {
  time: number;
  allDay?: boolean;
  title: string;
  detail: string;
  page: "parent-calendar" | "parent-assignments";
};
export function learnerAgenda(
  summary: ReturnType<typeof learnerSummary>,
  offices: Office[],
  now: number,
) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const through = new Date(start);
  through.setDate(through.getDate() + 7);
  const entries: AgendaItem[] = [];
  for (const item of summary.calendar ?? []) {
    if (item.scheduled > item.completed)
      entries.push({
        time: Date.parse(item.day + "T00:00:00"),
        allDay: true,
        title: "Study plan",
        detail: `${item.scheduled - item.completed} ${item.scheduled - item.completed === 1 ? "task" : "tasks"} remaining`,
        page: "parent-calendar",
      });
  }
  for (const item of summary.dates ?? []) {
    entries.push({
      time: Date.parse(item.startsAt),
      title: item.title,
      detail: item.room,
      page: "parent-calendar",
    });
  }
  for (const item of summary.assignments ?? []) {
    if (item.dueAt && !["submitted", "late", "excused"].includes(item.status))
      entries.push({
        time: Date.parse(item.dueAt),
        title: item.title,
        detail: "Due · " + item.roomName,
        page: "parent-assignments",
      });
  }
  if (summary.meetings)
    for (const room of offices) {
      for (const slot of room.slots) {
        if (slot.booked && !slot.office && slot.end > now)
          entries.push({
            time: slot.start,
            title: "Family meeting",
            detail: room.teacher + " · " + room.name,
            page: "parent-calendar",
          });
      }
    }
  return entries
    .filter((item) => item.time >= +start && item.time < +through)
    .sort((a, b) => a.time - b.time);
}
