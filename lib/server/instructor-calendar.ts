import "server-only";
import { reviewConflict } from "./review-schedule";
import { randomUUID } from "node:crypto";
import type { Classroom } from "../academy";
import { reject } from "./errors";
import { kvCompareAndSet, kvGet, kvSetNX } from "./storage";

// A classroom CAS alone cannot exclude simultaneous lessons in two classes.
// Serialize just the timetable check and write across all calendar adapters.
export async function saveWithCalendarCheck(
  previous: Classroom,
  next: Classroom,
  save: () => Promise<boolean>,
) {
  const changed = (next.events ?? []).filter(
    (event) =>
      Date.parse(event.endsAt ?? event.startsAt) > Date.now() &&
      (event.kind === "lesson" || event.kind === "exam") &&
      !previous.events?.some(
        (old) =>
          old.id === event.id &&
          old.startsAt === event.startsAt &&
          old.endsAt === event.endsAt &&
          old.kind === event.kind,
      ),
  );
  if (!changed.length) return save();

  const key = "instructor-calendar:v1:" + next.teacherId;
  const token = randomUUID();
  const start = Date.now();
  const acquired =
    (await kvSetNX(key, token, 90)) ||
    (await kvCompareAndSet(key, "free", token, 90));
  if (!acquired)
    reject("Instructor calendar is changing. Refresh and retry.", 409);
  try {
    const ids =
      (await kvGet<string[]>("academy-index:" + next.teacherId)) ?? [];
    const others = await Promise.all(
      ids
        .filter((id) => id !== next.id)
        .map((id) => kvGet<Classroom>("academy-room:" + id)),
    );
    for (const item of changed) {
      const from = Date.parse(item.startsAt);
      const to = item.endsAt ? Date.parse(item.endsAt) : from + 1;
      if (await reviewConflict(next.teacherId,from,to)) reject("Instructor unavailable for this session.",409);
      for (const room of [next, ...others]) {
        if (!room || room.teacherId !== next.teacherId) continue;
        if (
          room.events?.some((event) => {
            if (room.id === next.id && item.id === event.id) return false;
            if (event.kind !== "lesson" && event.kind !== "exam") return false;
            const time = Date.parse(event.startsAt);
            return (
              time < to &&
              (event.endsAt ? Date.parse(event.endsAt) : time + 1) > from
            );
          })
        )
          reject(
            "Instructor unavailable. Try a later hour or another day.",
            409,
          );
      }
    }
    if (Date.now() - start > 60000 || (await kvGet(key)) !== token)
      reject("Instructor calendar changed. Reload before saving.", 409);
    return await save();
  } finally {
    await kvCompareAndSet(key, token, "free", 90);
  }
}
