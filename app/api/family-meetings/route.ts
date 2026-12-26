import { reviewConflict, withInstructorCalendar } from "@/lib/server/review-schedule";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { loggedInAccount, type Account } from "@/lib/cloud";
import { kvGet, kvCompareAndSet, kvSetNX } from "@/lib/server/storage";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { meetingConsent } from "@/lib/server/consent-links";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { ApplicationError } from "@/lib/server/errors";
import { body, fail, json, sameOrigin } from "@/lib/http";
import type { Classroom } from "@/lib/academy";
import {
  changeMeetings,
  type Meeting,
  type Office,
} from "@/lib/domain/family-meetings";

export const dynamic = "force-dynamic";
const key = (teacher: string) => "family-office:v1:" + teacher;
const denied = () =>
  new ApplicationError("Meeting access changed. Reopen the calendar.", 403);
async function access(actor: Account, student: string | null) {
  if (actor.role === "instructor" && student === null)
    return { id: actor.id, booking: undefined };
  if (actor.role === "student" && student === actor.id)
    return {
      id: student,
      booking: { guardian: student, learner: student, grant: "self" },
    };
  if (actor.role === "parent" && student) {
    const grant = await meetingConsent(actor.id, student);
    if (grant)
      return {
        id: student,
        booking: { guardian: actor.id, learner: student, grant },
      };
  }
  throw denied();
}
async function roomFor(id: string, actor: Account, student: string | null) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw denied();
  const room = await kvGet<Classroom>("academy-room:" + id);
  if (
    !room ||
    (student
      ? !room.members.some((m) => m.id === student)
      : room.teacherId !== actor.id)
  )
    throw denied();
  const teacher = await kvGet<Account>("user:" + room.teacherId);
  if (
    !teacher ||
    teacher.suspended ||
    (await resolvedAccountRole(teacher)) !== "instructor"
  )
    throw denied();
  return room;
}
async function eligible(id: string, room: Classroom, joinedAt?: string) {
  const member = room.members.find((m) => m.id === id);
  if (!member || (joinedAt && joinedAt !== member.joinedAt)) return false;
  const actor = await kvGet<Account>("user:" + id);
  return (
    actor &&
    !actor.suspended &&
    (await resolvedAccountRole(actor)) === "student"
  );
}
async function validBooking(slot: Meeting, room: Classroom) {
  const b = slot.booking;
  if (!b || !(await eligible(b.learner, room, b.joinedAt))) return false;
  if (slot.office) return b.guardian === b.learner;
  return (await meetingConsent(b.guardian, b.learner)) === b.grant;
}
async function refresh(slot: Meeting, room: Classroom) {
  if (slot.booking && !(await validBooking(slot, room))) delete slot.booking;
  // A new enrollment cannot inherit a previous place, including a place
  // behind another learner who has not yet accepted the opening.
  if (slot.queue?.length) {
    const enrolled = new Map(room.members.map(member=>[member.id,member.joinedAt]));
    slot.queue = slot.queue.filter(item => enrolled.get(item.learner) === item.joinedAt);
  }
  // Only the first currently eligible learner may claim a released time.
  while (slot.queue?.length) {
    const first = slot.queue[0];
    if (await eligible(first.learner, room, first.joinedAt)) break;
    slot.queue.shift();
  }
}
async function readOffice(
  actor: Account,
  id: string,
  student: string | null,
): Promise<Office> {
  const room = await roomFor(id, actor, student);
  const records = (await kvGet<Meeting[]>(key(room.teacherId))) ?? [];
  const slots: Office["slots"] = [];
  for (const slot of records) {
    const now = Date.now();
    if (
      slot.roomId !== room.id ||
      slot.end <= now - 30 * 86400000 ||
      (student && !!slot.office !== (actor.role === "student"))
    )
      continue;
    await refresh(slot, room);
    const { booking, queue = [], ...visible } = slot;
    const mine =
      booking &&
      (!student ||
        (booking.guardian === actor.id && booking.learner === student));
    if ((slot.start <= now && !mine) || (!slot.office && booking && !mine))
      continue;
    const member =
      mine && !student
        ? room.members.find((m) => m.id === booking.learner)
        : undefined;
    const guardian =
      member && !slot.office
        ? await kvGet<Account>("user:" + booking!.guardian)
        : null;
    const offered = !!student && !booking && queue[0]?.learner === student;
    slots.push({
      ...visible,
      booked: !!mine,
      ...(mine ? { agenda: booking.agenda, actions: booking.actions } : {}),
      ...(member
        ? { participant: member.name + (guardian ? " · " + guardian.name : "") }
        : {}),
      ...(student && slot.office
        ? {
            waiting: queue.some((q) => q.learner === student),
            unavailable: !mine && !offered && (!!booking || queue.length > 0),
            offered,
          }
        : {}),
    });
  }
  const fresh = await roomFor(id, actor, student);
  if (fresh.teacherId !== room.teacherId) throw denied();
  // A cancellation, change of learner or revoked grant can race a directory lookup.
  const booked = slots.filter((slot) => slot.booked);
  if (booked.length) {
    const latest = await kvGet<Meeting[]>(key(fresh.teacherId));
    await Promise.all(
      booked.map(async (slot) => {
        const current = latest?.find(
          (m) => m.id === slot.id && m.roomId === id,
        );
        if (
          !current ||
          current.revision !== slot.revision ||
          !(await validBooking(current, fresh))
        )
          throw denied();
      }),
    );
  }
  return { id, name: fresh.name, teacher: fresh.teacherName, slots };
}
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const student = req.nextUrl.searchParams.get("learner");
    const { id, booking } = await access(actor, student);
    const ids = ((await kvGet<string[]>("academy-index:" + id)) ?? []).slice(
      0,
      40,
    );
    if (req.method === "POST") {
      const data = await body(req, 2048);
      const roomId = data.roomId;
      if (typeof roomId !== "string" || !ids.includes(roomId)) throw denied();
      const initial = await roomFor(roomId, actor, student);
      const k = key(initial.teacherId);
      const save = () => retryAtomicUpdate<Meeting[], void>(
        () => kvGet<Meeting[]>(k),
        async (old) => {
          const room = await roomFor(roomId, actor, student);
          if (room.teacherId !== initial.teacherId) throw denied();
          const rows = old ?? [];
          const target = rows.find(
            (item) => item.roomId === roomId && item.id === data.id,
          );
          if (target) await refresh(target, room);
          if (data.action === "move") {
            const other = rows.find(row=> row.roomId===roomId && row.id===data.to);
            if(other) await refresh(other, room);
          }
          const live = await loggedInAccount();
          if (!live || live.id !== actor.id || live.role !== actor.role)
            throw denied();
          const member = room.members.find((m) => m.id === student);
          if (
            student &&
            (!member ||
              member.joinedAt !==
                initial.members.find((m) => m.id === student)?.joinedAt)
          )
            throw denied();
          if ((await access(actor, student)).booking?.grant !== booking?.grant)
            throw denied();
          const next = changeMeetings(
            rows,
            data,
            roomId,
            randomUUID(),
            Date.now(),
            booking && { ...booking, joinedAt: member?.joinedAt },
          );
          const offered = next.find(s => !rows.some(r=>r.id===s.id));
          if (offered && await reviewConflict(initial.teacherId, offered.start, offered.end))
            throw new ApplicationError("Time unavailable for this instructor.", 409);
          return { next, result: undefined };
        },
        (old, next) =>
          old
            ? kvCompareAndSet(k, old, next, 121 * 86400)
            : kvSetNX(k, next, 121 * 86400),
      );
      if (data.action === "offer") await withInstructorCalendar(initial.teacherId, save);
      else await save();
    }
    const offices = await Promise.all(
      ids.map(async (roomId) => {
        try {
          return await readOffice(actor, roomId, student);
        } catch (error) {
          if (error instanceof ApplicationError && error.status === 403)
            return null;
          throw error;
        }
      }),
    );
    const current = await loggedInAccount();
    if (
      !current ||
      current.id !== actor.id ||
      current.role !== actor.role ||
      (await access(current, student)).booking?.grant !== booking?.grant
    )
      throw denied();
    return json({ offices: offices.filter(Boolean) });
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Meeting calendar unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
