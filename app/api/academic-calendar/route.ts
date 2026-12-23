import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json, sameOrigin, body } from "@/lib/http";
import { listPrograms, calendar, changeProgram } from "@/lib/server/program";
import { ApplicationError } from "@/lib/server/errors";
export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Refresh this page.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to continue.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const centers = await listPrograms(actor);
    const center = req.nextUrl.searchParams.get("center") ?? centers[0]?.id;
    if (!center && req.method === "GET") return json({ centers });
    if (!centers.some((c) => c.id === center))
      return fail("Center access required.", 403);
    if (req.method === "POST")
      await changeProgram(actor, center, await body(req, 20000));
    return json({ centers, center, view: await calendar(actor, center) });
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Refresh the calendar and retry.", 400);
  }
}
export { handle as GET, handle as POST };
