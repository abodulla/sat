import type { NextRequest } from "next/server";
import { seatOperations } from "@/lib/server/sponsored-seats";
import { loggedInAccount } from "@/lib/cloud";
import { sameOrigin, body, fail, json } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    return json(
      await seatOperations(
        actor,
        req.nextUrl.searchParams.get("center"),
        req.method === "POST" ? await body(req, 4096) : undefined,
      ),
    );
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Seat records unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
