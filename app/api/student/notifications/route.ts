import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import {
  getStudentNotificationState,
  markStudentNotificationsRead,
} from "@/lib/server/student-notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to view notifications.", 401);
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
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
    const conflict = accountContextConflict(request, user.id);
    if (conflict) return conflict;
    if (user.role !== "student") return fail("Student notifications are only available to student accounts.", 403);
    let input: Record<string, unknown>;
    try {
      input = await body(request, 12 * 1024);
    } catch {
      return fail("Enter a valid notification request.", 400);
    }
    if (input.action !== "mark-read" && input.action !== "mark-all-read")
      return fail("Unsupported notification action.", 400);
    const ids = input.action === "mark-read" ? [input.id] : input.ids;
    return json({ ok: true, ...(await markStudentNotificationsRead(user.id, ids)) });
  } catch (error) {
    return fail(
      error instanceof ApplicationError ? error.message :
        "Could not update notifications.",
      error instanceof ApplicationError ? error.status : 503,
    );
  }
}
