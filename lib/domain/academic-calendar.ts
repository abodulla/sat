import type { SiteCalendar } from "./room-reservations.ts";
import { changeRooms, sameSite } from "./room-reservations.ts";
import { reject } from "../server/errors.ts";

export type WindowSlot = {
  id: string;
  teacher: string;
  name: string;
  consent: string;
  branch: string;
  subject: string;
  start: number;
  end: number;
  register: boolean;
};
export type Cover = {
  id: string;
  teacher: string;
  slot: string;
  classId: string;
  event: string;
  from: number;
  until: number;
  management: string;
  ownerConsent: string;
  file?: string;
  revoked?: boolean;
  placement?: string;
};
export type Seat = {
  booking: string;
  classId: string;
  member: string;
  roomId: string;
  number: number;
};
export type ExamPlan = {
  id: string;
  name: string;
  classes: string[];
  questions: string[];
  form: string;
  start: number;
  end: number;
  release: number;
  approvals: string[];
  accepted: string[];
  seats: Seat[];
  management: Record<string, string>;
};
export type Program = {
  slots: WindowSlot[];
  cover: Cover[];
  exams: ExamPlan[];
  history: { at: string; action: string; actor: string; record: string }[];
};
export function program(s: SiteCalendar): Program {
  return (s.program ??= { slots: [], cover: [], exams: [], history: [] });
}
export function allocate(
  s: SiteCalendar,
  exam: ExamPlan,
  classId: string,
  roomId: string,
  people: string[],
  accessible: string[],
  now = Date.now(),
  occupiedUntil = exam.end,
) {
  const venue = s.rooms.find((v) => v.id === roomId);
  const branch = s.branches?.find((b) => b.classIds.includes(classId));
  if (!venue || !branch || !sameSite(branch.location, venue.location))
    reject("Choose a room at the participating branch.");
  if (
    !people.length ||
    new Set(people).size !== people.length ||
    people.length > venue.capacity ||
    accessible.some((p) => !people.includes(p)) ||
    (accessible.length && !venue.accessible)
  )
    reject("Check capacity and step-free access for this group.");
  if (!exam.accepted.includes(classId) || new Set(exam.approvals).size < 2)
    reject("Obtain both approvals and instructor consent first.", 403);
  if (occupiedUntil < exam.end || occupiedUntil > exam.release)
    reject("Review the accommodated exam window.");
  if (
    program(s).exams.some(
      (e) =>
        e.start < occupiedUntil &&
        e.seats.some(
          (seat) =>
            people.includes(seat.member) &&
            exam.start <
              (s.bookings.find((b) => b.id === seat.booking)?.end ?? e.end),
        ),
    )
  )
    reject("A learner already has a seat at this time.", 409);
  const booking = crypto.randomUUID();
  const next = changeRooms(
    s,
    {
      action: "reserve",
      id: booking,
      roomId,
      seats: people.length,
      start: exam.start,
      end: occupiedUntil,
    },
    now,
  );
  s.bookings = next.bookings;
  const sorted = [...people].sort(
    (a, b) => Number(accessible.includes(b)) - Number(accessible.includes(a)),
  );
  exam.seats.push(
    ...sorted.map((member, i) => ({
      member,
      classId,
      booking,
      roomId,
      number: i + 1,
    })),
  );
}
export function currentCover(
  s: SiteCalendar,
  cover: Cover,
  teacher: string,
  now = Date.now(),
) {
  const slot = program(s).slots.find((v) => v.id === cover.slot);
  return (
    !!slot &&
    teacher === cover.teacher &&
    teacher === slot.teacher &&
    !cover.revoked &&
    cover.from <= now &&
    now < cover.until &&
    cover.placement === s.placements?.[cover.classId] &&
    !!s.branches?.some(
      (b) => b.id === slot.branch && b.classIds.includes(cover.classId),
    )
  );
}
