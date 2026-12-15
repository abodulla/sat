import { loggedInAccount } from "@/lib/server/auth/sessions";
import { accountContextConflict, fail, json } from "@/lib/http";
import { studyAccess } from "@/lib/server/student-entitlements";
import { ApplicationError } from "@/lib/server/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const account = await loggedInAccount();
    if (!account) return fail("Sign in to view your study access.", 401);
    const conflict = accountContextConflict(request, account.id);
    if (conflict) return conflict;
    return json(await studyAccess(account));
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Your study access is temporarily unavailable.", 503);
  }
}
