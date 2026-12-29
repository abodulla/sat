import { centerScheduleEntries, type CenterRoomSummary } from "./consent-summaries.ts";
import { sameSite, vacant, type SiteCalendar } from "./room-reservations.ts";

type InstructorLink = { id: string; status: string; classrooms?: CenterRoomSummary[] };

/** A seat is one enrollment. Reporting never authorizes counting waiting learners. */
export function centerOverview(links: InstructorLink[], branch: string, now: number) {
  const instructors = new Set<string>();
  const classrooms = links.flatMap(link => {
    if (link.status !== "approved") return [];
    const shared = (link.classrooms ?? []).filter(room =>
      (!branch || room.branch?.id === branch) && (room.expiresAt === undefined || room.expiresAt > now));
    if (shared.length) instructors.add(link.id);
    return shared;
  });
  const seats = classrooms.filter(room => room.capacity !== undefined);
  const sessions = centerScheduleEntries(classrooms, { sessionsOnly: true }, now);
  const day = new Date(now).toDateString();
  const today = sessions.filter(event => new Date(event.startsAt).toDateString() === day);
  return {
    classrooms, sessions, today, instructors: instructors.size,
    enrolled: classrooms.reduce((n, room) => n + room.students, 0),
    seats: seats.length ? {
      count: seats.length,
      capacity: seats.reduce((n, room) => n + (room.capacity ?? 0), 0),
      used: seats.reduce((n, room) => n + room.students, 0),
      vacancies: seats.every(room => room.vacancies !== undefined)
        ? seats.reduce((n, room) => n + room.vacancies!, 0) : null,
      waitlist: seats.every(room => room.waitlist !== undefined)
        ? seats.reduce((n, room) => n + room.waitlist!, 0) : null,
    } : null,
  };
}

/** A planning hint only. Reservations revalidate availability at confirmation. */
export function upcomingSlot(calendar: SiteCalendar | undefined, branch: string, now: number, fresh: boolean) {
  if (!calendar || !fresh) return null;
  const location = calendar.branches?.find(b => b.id === branch)?.location;
  if (branch && !location) return null;
  const rooms = calendar.rooms.filter(room => !location || sameSite(location, room.location));
  const halfHour = 30 * 60_000;
  const start = (Math.floor(now / halfHour) + 1) * halfHour;
  const end = start + 2 * halfHour;
  const available = rooms.filter(room => vacant(calendar, room.id, start, end));
  return { count: rooms.length, free: available.length, start, end };
}
