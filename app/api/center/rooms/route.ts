import type { NextRequest } from "next/server";
import {
  accountContextConflict,
  body,
  fail,
  json,
  sameOrigin,
} from "@/lib/http";
import { loggedInAccount } from "@/lib/cloud";
import { venueCalendar } from "@/lib/server/venue-bookings";
import { ApplicationError } from "@/lib/server/errors";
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
    const input = req.method === "GET" ? undefined : await body(req, 4096);
    if (
      input &&
      ["addBranch", "removeBranch", "place", "link"].includes(
        String(input.action),
      ) &&
      !req.headers.has("x-sat-account")
    )
      return fail("Refresh your account before saving.", 409);
    // Evidence and reviewer identities belong exclusively to the review API.
    const { rooms, bookings, branches } = await venueCalendar(actor, input);
    return json({
      rooms, bookings,
      branches: branches?.map(({ id, name, location, classIds }) => ({ id, name, location, classIds })),
    });
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Room schedule unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
