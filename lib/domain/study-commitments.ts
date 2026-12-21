import type { ClassroomEvent } from "./classroom-events.ts";
import { localDateKey } from "./study.ts";

export type StudyCommitment = {
  id: string;
  roomId: string;
  roomName: string;
  title: string;
  source: "assignment" | "event";
  kind: "assignment" | "quiz" | "exam" | "lesson" | "deadline" | "other";
  startsAt: string | null;
  endsAt: string | null;
  durationMinutes: number | null;
  status: "open" | "submitted" | "closed" | "scheduled";
};

export type StudyClassroomSource = {
  id: string;
  name: string;
  assignments: readonly {
    id: string;
    title: string;
    kind: "assignment" | "quiz" | "exam";
    dueAt: string | null;
    durationMinutes: number;
  }[];
  events: readonly ClassroomEvent[];
  /** The caller must supply only the signed-in student's submissions. */
  submissions: readonly { assignmentId: string }[];
};

/** Only deadline/session metadata leaves this projection, never answer content. */
export function classroomStudyCommitments(
  rooms: readonly StudyClassroomSource[],
  now: string,
): StudyCommitment[] {
  const timestamp = Date.parse(now);
  if (!Number.isFinite(timestamp)) throw new Error("Invalid coursework date.");
  const items: StudyCommitment[] = [];
  for (const room of rooms) {
    const submitted = new Set(
      room.submissions.map((item) => item.assignmentId),
    );
    for (const assignment of room.assignments) {
      const dueAt =
        assignment.dueAt && Number.isFinite(Date.parse(assignment.dueAt))
          ? new Date(assignment.dueAt).toISOString()
          : null;
      items.push({
        id: assignment.id,
        roomId: room.id,
        roomName: room.name,
        title: assignment.title,
        source: "assignment",
        kind: assignment.kind,
        startsAt: dueAt,
        endsAt: null,
        durationMinutes:
          Number.isFinite(assignment.durationMinutes) &&
          assignment.durationMinutes > 0
            ? assignment.durationMinutes
            : null,
        status: submitted.has(assignment.id)
          ? "submitted"
          : dueAt && Date.parse(dueAt) < timestamp
            ? "closed"
            : "open",
      });
    }
    for (const event of room.events) {
      if (!Number.isFinite(Date.parse(event.startsAt))) continue;
      const endsAt =
        event.endsAt &&
        Number.isFinite(Date.parse(event.endsAt)) &&
        Date.parse(event.endsAt) > Date.parse(event.startsAt)
          ? event.endsAt
          : null;
      items.push({
        id: event.id,
        roomId: room.id,
        roomName: room.name,
        title: event.title,
        source: "event",
        kind: event.kind,
        startsAt: new Date(event.startsAt).toISOString(),
        endsAt,
        durationMinutes: endsAt
          ? Math.ceil((Date.parse(endsAt) - Date.parse(event.startsAt)) / 60000)
          : null,
        status: "scheduled",
      });
    }
  }
  return items.sort(
    (a, b) =>
      (a.startsAt ?? "9999").localeCompare(b.startsAt ?? "9999") ||
      a.roomName.localeCompare(b.roomName) ||
      a.id.localeCompare(b.id),
  );
}

export function commitmentDate(item: StudyCommitment): string | null {
  return item.startsAt ? localDateKey(new Date(item.startsAt)) : null;
}

export function commitmentOccursOnDate(
  item: StudyCommitment,
  day: string,
): boolean {
  if (!item.startsAt) return false;
  if (item.source === "assignment" || !item.endsAt)
    return commitmentDate(item) === day;
  const start = new Date(day + "T00:00:00");
  const next = new Date(start);
  next.setDate(next.getDate() + 1);
  return (
    Date.parse(item.startsAt) < next.getTime() &&
    Date.parse(item.endsAt) > start.getTime()
  );
}
