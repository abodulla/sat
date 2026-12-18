/** Shared classroom events. Events are visible only through authorized classroom detail. */
export type ClassroomEventKind = "lesson" | "exam" | "deadline" | "other";
export type ClassroomEvent = {
  id: string;
  title: string;
  description: string;
  kind: ClassroomEventKind;
  startsAt: string;
  endsAt: string | null;
  venue?: {id:string;name:string;location:string;capacity:number};
  createdAt: string;
  createdBy: string;
};
export type ClassroomAgendaItem = {
  id: string;
  source: "event" | "assignment";
  title: string;
  description: string;
  kind: ClassroomEventKind;
  startsAt: string;
  endsAt: string | null;
};

export const MAX_CLASSROOM_EVENTS = 60;
export const CLASS_EVENT_KINDS: readonly ClassroomEventKind[] = ["lesson","exam","deadline","other"];

function checkedTimestamp(raw: unknown): string {
  if (typeof raw !== "string" || raw.length > 40 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(raw))
    throw new Error("Choose a valid event date and time with a time zone.");
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()))
    throw new Error("Choose a valid event date and time.");
  return date.toISOString();
}

export function classroomEventDraft(input: Record<string, unknown>) {
  const title = typeof input.title === "string" ? input.title.trim().replace(/\s+/g," ") : "";
  const description = typeof input.description === "string" ? input.description.trim().replace(/\r\n?/g,"\n") : "";
  const kind = input.kind;
  if (title.length < 3 || title.length > 100)
    throw new Error("Event title must be 3–100 characters.");
  if (description.length > 600)
    throw new Error("Event details must be 600 characters or fewer.");
  if (typeof kind !== "string" || !CLASS_EVENT_KINDS.includes(kind as ClassroomEventKind))
    throw new Error("Select a valid event type.");
  const startsAt = checkedTimestamp(input.startsAt);
  const endsAt = input.endsAt === null || input.endsAt === "" || input.endsAt === undefined
    ? null : checkedTimestamp(input.endsAt);
  if (endsAt !== null && (endsAt <= startsAt || Date.parse(endsAt)-Date.parse(startsAt)>7*86400000))
    throw new Error("End time must follow start time and be within seven days.");
  return {title,description,kind:kind as ClassroomEventKind,startsAt,endsAt};
}

export function upsertClassroomEvent(
  existing: readonly ClassroomEvent[],
  event: ClassroomEvent,
): ClassroomEvent[] {
  if (!existing.some(item => item.id === event.id) && existing.length >= MAX_CLASSROOM_EVENTS)
    throw new Error("This class has 60 calendar events. Remove an old event before adding more.");
  return [...existing.filter(item=>item.id!==event.id),event]
    .sort((a,b)=>a.startsAt.localeCompare(b.startsAt)||a.id.localeCompare(b.id));
}

export function classroomAgenda(
  events: readonly ClassroomEvent[],
  assignments: readonly {id:string;title:string;description:string;dueAt:string|null}[],
): ClassroomAgendaItem[] {
  const manual = events.map(event=>({
    id:event.id,source:"event" as const,title:event.title,description:[event.description,event.venue && event.venue.name + " · " + event.venue.location].filter(Boolean).join(" · "),
    kind:event.kind,startsAt:event.startsAt,endsAt:event.endsAt,
  }));
  const deadlines = assignments.flatMap(item => {
    if (!item.dueAt || !Number.isFinite(Date.parse(item.dueAt))) return [];
    return [{
      id:item.id,source:"assignment" as const,title:item.title,description:item.description,
      kind:"deadline" as const,startsAt:new Date(item.dueAt).toISOString(),endsAt:null,
    }];
  });
  return [...manual,...deadlines].sort((a,b)=>
    a.startsAt.localeCompare(b.startsAt)||a.id.localeCompare(b.id));
}
