import { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { gradeMathResponses, mathInputQuestions } from "@/lib/domain/math-response";
import { isMockExamRequestLimited } from "@/lib/server/mock-exams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return json({questions:mathInputQuestions.map(({id,category,prompt})=>({id,category,prompt}))});
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const address = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await isMockExamRequestLimited(address, "numeric-public:" + address)) return fail("Too many requests. Try again later.",429);
  try {
    const data = await body(req);
    if (!Array.isArray(data.responses) || data.responses.length !== mathInputQuestions.length)
      return fail("Submit exactly twelve numeric responses.",400);
    return json(gradeMathResponses(data.responses));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Unable to grade numeric responses.",400);
  }
}
