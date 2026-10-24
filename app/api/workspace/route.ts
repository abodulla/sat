import { NextRequest } from "next/server";
import { loggedInAccount, getWorkspace, saveWorkspace } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { parseImport } from "@/lib/core";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Not signed in.", 401);
    return json({ data: await getWorkspace(user.id) });
  } catch {
    return fail("Cloud storage unavailable.", 503);
  }
}
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Not signed in.", 401);
    const input = await body(req, 2 * 1024 * 1024);
    const data = parseImport(input.data);
    await saveWorkspace(user.id, data);
    return json({ ok: true });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Save failed.", 400);
  }
}
