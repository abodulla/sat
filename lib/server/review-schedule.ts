import "server-only";
import { randomUUID } from "node:crypto";
import type { Classroom } from "../academy";
import type { Meeting } from "../domain/family-meetings";
import type { SiteCalendar } from "../domain/room-reservations";
import { kvGet, kvCompareAndSet, kvSetNX } from "./storage";
import { reject } from "./errors";

export type ActionOwner = {
  id: string;
  name: string;
  grant: string;
  expiresAt?: number;
};
export type ReviewMeeting = {
  id: string;
  scope: string;
  classroomId: string;
  teacherId: string;
  from: string;
  to: string;
  report: string;
  start: number;
  end: number;
  tasks: {
    id: string;
    owner: ActionOwner;
    task: string;
    due: string;
    result?: string;
  }[];
  history: { at: number; by: string; text: string }[];
};
export const reviewKey = (center: string) => "academic-meetings:v1:" + center;
export const reviewIndex = (teacher: string) =>
  "academic-schedule:v1:" + teacher;
export async function reviewConflict(
  teacher: string,
  from: number,
  to: number,
) {
  const centers = (await kvGet<string[]>(reviewIndex(teacher))) ?? [];
  const calendars = await Promise.all(
    centers.map((id) => kvGet<ReviewMeeting[]>(reviewKey(id))),
  );
  return calendars.some((rows) =>
    rows?.some((m) => m.teacherId === teacher && m.start < to && m.end > from),
  );
}
export async function checkReviewSlot(
  center: string,
  teacher: string,
  start: number,
  end: number,
) {
  const [ids, office, sites] = await Promise.all([
    kvGet<string[]>("academy-index:" + teacher),
    kvGet<Meeting[]>("family-office:v1:" + teacher),
    kvGet<SiteCalendar>("center-rooms:v1:" + center),
  ]);
  const rooms = await Promise.all(
    (ids ?? []).map((id) => kvGet<Classroom>("academy-room:" + id)),
  );
  if (
    office?.some((s) => s.start < end && s.end > start) ||
    sites?.program?.cover.some(
      (c) =>
        !c.revoked && c.teacher === teacher && c.from < end && c.until > start,
    ) ||
    rooms.some(
      (r) =>
        r?.teacherId === teacher &&
        r.events?.some(
          (e) =>
            Date.parse(e.startsAt) < end &&
            (e.endsAt ? Date.parse(e.endsAt) : Date.parse(e.startsAt) + 1) >
              start,
        ),
    ) ||
    (await reviewConflict(teacher, start, end))
  )
    reject("The instructor is unavailable at this time.", 409);
}
// The same lock used by classroom lessons and exams. The center calendar's CAS
// additionally prevents the center coordinator from double-booking across classes.
export async function withInstructorCalendar<T>(
  teacher: string,
  save: () => Promise<T>,
) {
  const key = "instructor-calendar:v1:" + teacher;
  const token = randomUUID();
  if (
    !(await kvSetNX(key, token, 90)) &&
    !(await kvCompareAndSet(key, "free", token, 90))
  )
    reject("Instructor calendar is changing. Refresh and retry.", 409);
  try {
    return await save();
  } finally {
    await kvCompareAndSet(key, token, "free", 90);
  }
}
