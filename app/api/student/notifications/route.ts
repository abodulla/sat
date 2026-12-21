import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  getStudentNotificationState,
  markStudentNotificationsRead,
} from "@/lib/server/student-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to view notifications.", 401);
    if (user.role !== "student") return fail("Student notifications are only available to student accounts.", 403);
    return json(await getStudentNotificationState(user.id));
  } catch {
    return fail("Notifications are temporarily unavailable.", 503);
  }
}

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to update notifications.", 401);
    if (user.role !== "student") return fail("Student notifications are only available to student accounts.", 403);
    const input = await body(request, 12 * 1024);
    if (input.action !== "mark-read" && input.action !== "mark-all-read")
      return fail("Unsupported notification action.", 400);
    const ids = input.action === "mark-read" ? [input.id] : input.ids;
    return json({ ok: true, ...(await markStudentNotificationsRead(user.id, ids)) });
  } catch (error) {
    return fail(
      error instanceof ApplicationError ? error.message :
        error instanceof Error ? error.message : "Could not update notifications.",
      error instanceof ApplicationError ? error.status : 503,
    );
  }
}
