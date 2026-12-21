import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { getTeacherBank, getTeacherVersion, changeTeacherBank } from "@/lib/server/teacher-bank";
import { ApplicationError } from "@/lib/server/errors";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    if (user.role !== "instructor") return fail("Instructor access required.", 403);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    await requireFeature(user, "questions.bank");
    const params = req.nextUrl.searchParams;
    if (params.has("id"))
      return json({question: await getTeacherVersion(user, params.get("id")!, Number(params.get("version")))});
    return json({ questions: await getTeacherBank(user) });
  } catch (error) {
    return entitlementFailure(error) ?? fail(error instanceof ApplicationError ? error.message : "Question bank unavailable.",
      error instanceof ApplicationError ? error.status : 503);
  }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue.", 401);
    if (user.role !== "instructor") return fail("Instructor access required.", 403);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const input = await body(req, 42000);
    const action = input.action;
    if (action !== "create" && action !== "update" && action !== "archive")
      return fail("Choose a valid question bank action.", 400);
    await requireFeature(user, "questions.bank", true);
    const question = await changeTeacherBank(user, action, input);
    return json({ question }, action === "create" ? 201 : 200);
  } catch (error) {
    const status = error instanceof ApplicationError ? error.status : 400;
    return entitlementFailure(error) ?? fail(error instanceof Error ? error.message : "Unable to save question.", status);
  }
}
