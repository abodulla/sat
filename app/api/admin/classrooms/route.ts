import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { listAdminClassrooms } from "@/lib/classrooms";
import { fail, json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    const raw = req.nextUrl.searchParams.get("page") ?? "0";
    if (!/^(0|[1-9]\\d{0,3})$/.test(raw))
      return fail("Invalid directory page.", 400);

    return json(await listAdminClassrooms(Number(raw), 10));
  } catch {
    return fail("Classroom directory temporarily unavailable.", 503);
  }
}
