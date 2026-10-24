import { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import {
  getMockExam,
  updateMockExam,
  isMockExamRequestLimited,
  MockExamOverloadError,
} from "@/lib/server/mock-exams";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(req: NextRequest, { params }: Context) {
  try {
    const address =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (await isMockExamRequestLimited(address))
      return fail("Too many exam requests. Please try again later.", 429);
    const { id } = await params;
    return json(await getMockExam(id, req.headers.get("x-exam-token") ?? ""));
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Mock exam is unavailable.",
      error instanceof MockExamOverloadError ? 429 : 404,
    );
  }
}
export async function POST(req: NextRequest, { params }: Context) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const address =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (await isMockExamRequestLimited(address))
      return fail("Too many exam requests. Please try again later.", 429);
    const { id } = await params;
    return json(
      await updateMockExam(
        id,
        req.headers.get("x-exam-token") ?? "",
        await body(req),
      ),
    );
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Unable to save exam.",
      error instanceof MockExamOverloadError ? 429 : 400,
    );
  }
}
