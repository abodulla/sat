import { project } from "@/lib/server/academic-calculation";
import { personalChanges } from "@/lib/server/academic-records";
import { emptyData } from "@/lib/core";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { examHistory } from "@/lib/server/exam-history";
import { examCompletions } from "@/lib/server/exam-completions";
import { normalizeExamData } from "@/lib/domain/mock-exams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to review saved exams.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (user.role !== "student") return fail("Student access required.", 403);
    await examCompletions.recover(user.id);
    const cursor = req.nextUrl.searchParams.get("cursor") ?? undefined;
    if (cursor && cursor.length > 120) return fail("Invalid history cursor.", 400);
    const limit = Number(req.nextUrl.searchParams.get("limit") ?? 20);
    const page = await examHistory.page(user.id, cursor, limit);
    return json({...page,records:project({...emptyData(),mockExams:page.records},await personalChanges(user.id)).mockExams});
  } catch (error) {
    return fail(error instanceof RangeError ? error.message : "Saved exam history is temporarily unavailable.",
      error instanceof RangeError ? 400 : 503);
  }
}

/** Preserve every valid imported attempt before reducing the workspace cache. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to import saved exams.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (user.role !== "student") return fail("Student access required.", 403);
    const input = await body(req, 2 * 1024 * 1024);
    if (!Array.isArray(input.records) || input.records.length > 50)
      return fail("Import up to 50 exam results at a time.", 400);
    const records = normalizeExamData({ mockExams: input.records }).mockExams ?? [];
    if (records.length !== input.records.length)
      return fail("The exam import contains invalid or duplicate results.", 400);
    await examHistory.archiveWorkspace(user.id, records);
    return json({ archived: records.length });
  } catch {
    return fail("Exam history was not confirmed. Keep your backup and retry importing.", 503);
  }
}
