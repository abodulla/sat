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
  if (!teacher || (await resolvedAccountRole(teacher)) !== "instructor")
    throw denied();
  return room;
}
async function validBooking(slot: Meeting, room: Classroom) {
  const b = slot.booking;
  if (!b || !room.members.some((m) => m.id === b.learner)) return false;
  return (await meetingConsent(b.guardian, b.learner)) === b.grant;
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
    if (slot.roomId !== room.id || slot.start <= Date.now()) continue;
    const { booking, ...visible } = slot;
    const booked = !!booking && (await validBooking(slot, room));
    if (
      student &&
      booked &&
      (booking?.guardian !== actor.id || booking.learner !== student)
    )
      continue;
    const member =
      booked && booking
        ? room.members.find((m) => m.id === booking.learner)
        : undefined;
    const guardian =
      member && !student
        ? await kvGet<Account>("user:" + booking!.guardian)
        : null;
    slots.push({
      ...visible,
      booked,
      ...(member && guardian
        ? { participant: member.name + " · " + guardian.name }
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
      await retryAtomicUpdate<Meeting[], void>(
        () => kvGet<Meeting[]>(k),
        async (old) => {
          const room = await roomFor(roomId, actor, student);
          if (room.teacherId !== initial.teacherId) throw denied();
          const rows = old ?? [];
          const target = rows.find(
            (item) => item.roomId === roomId && item.id === data.id,
          );
          if (target?.booking && !(await validBooking(target, room)))
            delete target.booking;
          if ((await access(actor, student)).booking?.grant !== booking?.grant)
            throw denied();
          const next = changeMeetings(
            rows,
            data,
            roomId,
            randomUUID(),
            Date.now(),
            booking,
          );
          return { next, result: undefined };
        },
        (old, next) =>
          old
            ? kvCompareAndSet(k, old, next, 92 * 86400)
            : kvSetNX(k, next, 92 * 86400),
      );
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
