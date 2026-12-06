import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { startMockExam, isMockExamStartLimited } from "@/lib/server/mock-exams";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to start SAT exams.", 401);
    if (user.role !== "student") return fail("Student access required.", 403);
    const input = await body(req);
    if (input.action !== "start") return fail("Unknown exam action.");
    if (input.format !== undefined && input.format !== "compact" && input.format !== "sat-practice" && input.format !== "adaptive-practice" && input.format !== "sat-adaptive")
      return fail("Unknown exam format.", 400);
    const address =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (await isMockExamStartLimited(address, user.id))
      return fail("Mock exam start limit reached. Try again in an hour.", 429);
    return json(await startMockExam(input.format === "sat-practice" || input.format === "adaptive-practice" || input.format === "sat-adaptive" ? input.format : "compact", user.id), 201);
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : "Mock exam is unavailable.",
      503,
    );
  }
}
