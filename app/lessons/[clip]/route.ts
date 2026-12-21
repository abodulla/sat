import { readFile } from "node:fs/promises";
import { loggedInAccount } from "@/lib/cloud";
import { workshops } from "@/lib/content/workshops";
import { accountContextConflict, fail } from "@/lib/http";
import { catalogExclusions } from "@/lib/server/catalog-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Resolve only bundled workshop names. Keep the original playback URL, but
// recheck every request, including seeks, after a reviewer withdraws a film.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ clip: string }> },
) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to watch a lesson.", 401);
    const conflict = accountContextConflict(request, actor.id);
    if (conflict) return conflict;
    if (actor.role !== "student" && actor.role !== "admin")
      return fail("Lesson unavailable.", 403);
    const { clip } = await params;
    const workshop = workshops.find((item) => item.skill + ".webm" === clip);
    if (
      !workshop ||
      (actor.role === "student" &&
        (await catalogExclusions()).has("video:" + workshop.skill))
    )
      return fail("Lesson unavailable.", 404);

    const film = await readFile(
      process.cwd() + "/lib/content/lessons/" + workshop.skill + ".webm",
    );
    const size = film.byteLength;
    const headers = new Headers({
      "Content-Type": "video/webm",
      "Cache-Control": "private, no-store",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Accept-Ranges": "bytes",
    });
    const range = request.headers.get("range");
    let first = 0,
      last = size - 1;
    if (range !== null) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (parts?.[1]) {
        first = Number(parts[1]);
        if (parts[2]) last = Math.min(last, Number(parts[2]));
      } else if (parts?.[2]) {
        first = Math.max(0, size - Number(parts[2]));
      } else first = size;
      if (first > last || first >= size) {
        headers.set("Content-Range", "bytes */" + size);
        return new Response(null, { status: 416, headers });
      }
      headers.set("Content-Range", `bytes ${first}-${last}/${size}`);
    }
    headers.set("Content-Length", String(last - first + 1));
    return new Response(new Uint8Array(film.subarray(first, last + 1)), {
      headers,
      status: range === null ? 200 : 206,
    });
  } catch {
    return fail("Video unavailable. Try the transcript.", 503);
  }
}
