import { NextRequest } from "next/server";
import { cloudEnabled } from "@/lib/server/storage";
import { confirmPasswordReset } from "@/lib/server/auth/password-reset";
import { ApplicationError } from "@/lib/server/errors";
import { requestAddress } from "@/lib/server/request-address";
import { body, fail, json, sameOrigin } from "@/lib/http";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  if(!cloudEnabled)return fail("Private accounts are unavailable.",503);
  try {
    const payload=await body(req,4096);
    return json(await confirmPasswordReset(payload.token, payload.password, requestAddress(req)));
  } catch(e) {
    return e instanceof ApplicationError
      ? fail(e.message,e.status)
      : fail("Password recovery is temporarily unavailable.",503);
  }
}
