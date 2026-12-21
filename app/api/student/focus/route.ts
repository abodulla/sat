import type { NextRequest } from "next/server";
import { loggedInAccount, kvGet, kvSetNX, rateLimited } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  changeFocus,
  focusAt,
  type FocusTimer,
} from "@/lib/domain/focus-timer";

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "student") return fail("Student access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    const key = "focus-timer:v1:" + actor.id;
    const old = await kvGet<FocusTimer>(key);
    if (req.method === "GET") {
      const now = Date.now();
      return json({ ...focusAt(old, now), now });
    }
    if (await rateLimited("focus:" + actor.id, 90, 300))
      return fail("Try again later.", 429);
    const input = await body(req, 1000).catch(() => null);
    if (!input) return fail("Invalid timer request.");
    const next = changeFocus(old, input, Date.now());
    const saved = old
      ? await kvCompareAndSet(key, old, next)
      : await kvSetNX(key, next);
    if (!saved) return fail("The timer changed. Reload the timer.", 409);
    return json({ ...next, now: Date.now() });
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Focus timer unavailable. Try again.", 503);
  }
}

export { handle as GET, handle as POST };
