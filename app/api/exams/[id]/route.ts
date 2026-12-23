import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { ExamCompletionUnavailableError } from "@/lib/server/exam-completion-store";
import {
  getMockExam,
  updateMockExam,
  isMockExamRequestLimited,
  MockExamOverloadError,
  MockExamUnavailableError,
} from "@/lib/server/mock-exams";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(req: NextRequest, { params }: Context) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue your SAT exam.", 401);
    if (user.role !== "student") return fail("Student access required.", 403);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const address = requestAddress(req);
    if (await isMockExamRequestLimited(address, user.id))
      return fail("Too many exam requests. Please try again later.", 429);
    const { id } = await params;
    return json({...await getMockExam(id, req.headers.get("x-exam-token") ?? "", user.id),canExtend:user.extendedPracticeTime===true});
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Mock exam is unavailable.",
      error instanceof ExamCompletionUnavailableError ? 503 : error instanceof MockExamOverloadError ? 429 : 404,
    );
  }
}
export async function POST(req: NextRequest, { params }: Context) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to continue your SAT exam.", 401);
    if (user.role !== "student") return fail("Student access required.", 403);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const address = requestAddress(req);
    if (await isMockExamRequestLimited(address, user.id))
      return fail("Too many exam requests. Please try again later.", 429);
    const { id } = await params;
    const input=await body(req);
    if(input.action==="extend"&&user.extendedPracticeTime!==true)return fail("Extra practice time requires administrator approval.",403);
    return json({...await updateMockExam(
        id,
        req.headers.get("x-exam-token") ?? "",
        input,
        user.id,
      ),canExtend:user.extendedPracticeTime===true});
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Unable to save exam.",
      error instanceof ExamCompletionUnavailableError ? 503 : error instanceof MockExamOverloadError ? 429 :
      error instanceof MockExamUnavailableError ? 404 : 400,
    );
  }
}
