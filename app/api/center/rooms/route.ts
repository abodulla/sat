import type { NextRequest } from "next/server";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { loggedInAccount, kvGet, kvSetNX } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { ApplicationError } from "@/lib/server/errors";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { changeRooms, type SiteCalendar } from "@/lib/domain/room-reservations";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "center")
      return fail("Learning center access required.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;
    const key = "center-rooms:v1:" + actor.id;
    const empty = { rooms: [], bookings: [] };
    const read = () => kvGet<SiteCalendar>(key);
    if (req.method === "GET") return json((await read()) ?? empty);
    const input = await body(req, 4096);
    const state = await retryAtomicUpdate<SiteCalendar, SiteCalendar>(
      read,
      (old) => {
        const next = changeRooms(old ?? empty, input, Date.now());
        return { next, result: next };
      },
      (old, next) =>
        old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
    );
    return json(state);
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Room schedule unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
