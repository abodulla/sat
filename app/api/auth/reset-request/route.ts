import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { cloudEnabled } from "@/lib/server/storage";
import { requestPasswordReset } from "@/lib/server/auth/password-reset";
import { ApplicationError } from "@/lib/server/errors";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { emailRequestContext } from "@/lib/server/auth/email-policy";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  if (!cloudEnabled) return fail("Private accounts are unavailable.", 503);
  try {
    const payload = await body(req, 2048);
    const ip = requestAddress(req);
    return json(
      await requestPasswordReset(payload.email, ip, emailRequestContext(req)),
    );
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Password recovery is temporarily unavailable.", 503);
  }
}
