import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { getTeacherBank, changeTeacherBank } from "@/lib/server/teacher-bank";
import { ApplicationError } from "@/lib/server/errors";
import { body, fail, json, sameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    return json({ questions: await getTeacherBank(user) });
  } catch (error) {
    return fail(error instanceof ApplicationError ? error.message : "Question bank unavailable.",
      error instanceof ApplicationError ? error.status : 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    const input = await body(req, 18000);
    const action = input.action;
    if (action !== "create" && action !== "update" && action !== "archive")
      return fail("Choose a valid question bank action.", 400);
    const question = await changeTeacherBank(user, action, input);
    return json({ question }, action === "create" ? 201 : 200);
  } catch (error) {
    const status = error instanceof ApplicationError ? error.status : 400;
    return fail(error instanceof Error ? error.message : "Unable to save question.", status);
  }
}
