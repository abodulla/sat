import { NextRequest } from "next/server";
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
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    return json(
      await requestPasswordReset(payload.email, ip, emailRequestContext(req)),
    );
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Password recovery is temporarily unavailable.", 503);
  }
}
