import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import {
  listDailyWorkspaceBackups,
  readDailyWorkspaceBackup,
} from "@/lib/server/workspace-backups";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Read-only, authenticated snapshots. No admin or other user can supply an ID:
 * the logged-in session always determines which account is queried.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to view your private backups.", 401);
    if (user.role === "admin")
      return fail("Student or instructor workspace required.", 403);
    const date = req.nextUrl.searchParams.get("date");
    if (date !== null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
        return fail("Invalid backup date.", 400);
      const snapshot = await readDailyWorkspaceBackup(user.id, date);
      return snapshot
        ? json({ backup: snapshot })
        : fail("No cloud backup is available for that date.", 404);
    }
    return json({ backups: await listDailyWorkspaceBackups(user.id) });
  } catch (error) {
    if (error instanceof RangeError) return fail(error.message, 400);
    return fail("Private backups are temporarily unavailable.", 503);
  }
}
