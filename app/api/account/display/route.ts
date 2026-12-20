import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { kvGet, kvSetNX, kvCompareAndSet, rateLimited } from "@/lib/server/storage";
import { defaultDisplay, validDisplayPatch, type Display } from "@/lib/domain/display";

export const dynamic = "force-dynamic";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor?.role) return fail("Sign in required.", 401);
    if (actor.id !== req.headers.get("x-sat-account") || actor.role !== req.nextUrl.searchParams.get("role"))
      return fail("Account or role changed. Reopen the workspace.", 409);
    const key = "display:v1:" + actor.id + ":" + actor.role;
    const read = () => kvGet<Display>(key);
    if (req.method === "GET") return json((await read()) ?? defaultDisplay);
    if (await rateLimited(key + ":writes", 240, 300)) return fail("Try again shortly.", 429);
    const { patch, expected } = await body(req, 2048);
    if (!validDisplayPatch(patch, actor.role) || !validDisplayPatch(expected, actor.role))
      return fail("Choose valid display options.", 400);
    const keys = Object.keys(patch) as (keyof Display)[];
    if (!keys.length || keys.some(k => !Object.hasOwn(expected,k))) return fail("Expected values required.", 400);
    // Merge unrelated changes, but require review of a competing edit to the same field.
    for (let retry = 0; retry < 4; retry++) {
      const before = await read();
      const current = before ?? defaultDisplay;
      if (keys.every(k => current[k] === patch[k])) return json(current);
      if (keys.some(k => current[k] !== expected[k] && current[k] !== patch[k])) break;
      const next = { ...current, ...patch };
      if (before ? await kvCompareAndSet(key,before,next) : await kvSetNX(key,next)) return json(next);
    }
    return fail("Display settings changed elsewhere. Review the saved choices.", 409);
  } catch {
    return fail("Could not sync display settings.", 503);
  }
}
export {handle as GET, handle as PUT};
