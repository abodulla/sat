import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { emailRequestContext } from "@/lib/server/auth/email-policy";
import { changeCredentials } from "@/lib/server/auth/account-security";
import { ApplicationError } from "@/lib/server/errors";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in again to change your account.", 401);
    if (request.headers.get("x-sat-account") !== actor.id)
      return fail("Reload the current account before making changes.", 409);
    const input = await body(request, 2048).catch(() => null);
    if (!input) return fail("Enter valid account details.");
    return json(
      await changeCredentials(actor, input, emailRequestContext(request)),
    );
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail(
          "We could not confirm the change. Check your account before retrying.",
          503,
        );
  }
}
