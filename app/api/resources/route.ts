import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount, rateLimited } from "@/lib/cloud";
import { ApplicationError } from "@/lib/server/errors";
import { resourceDesk } from "@/lib/server/resources";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    if (actor.role === "parent")
      return fail("Resource access is restricted.", 403);
    let input;
    if (req.method === "POST") {
      if (await rateLimited("resources:" + actor.id, 120, 600))
        return fail("Too many changes. Try again later.", 429);
      try {
        input = await body(req, 32000);
      } catch {
        return fail("Invalid resource request.");
      }
    }
    const view = await resourceDesk(actor, input);
    const download = req.nextUrl.searchParams.get("download");
    if (download !== null) {
      const item = view.reading.find((r) => r.id === download);
      if (!item || !("text" in item.material))
        return fail("Material no longer available.", 403);
      return new Response(
        [
          item.title,
          item.by,
          item.source,
          item.material.text,
          item.material.alternative,
        ].join("\n\n"),
        {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "content-disposition":
              "attachment; filename=SAT-material-v" + item.version + ".txt",
            "cache-control": "private, no-store",
            "x-content-type-options": "nosniff",
          },
        },
      );
    }
    return json(view);
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Resource service unavailable. Refresh and try again.", 503);
  }
}
export { handle as GET, handle as POST };
