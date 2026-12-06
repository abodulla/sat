import { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { gradeMathResponses, mathInputQuestions } from "@/lib/domain/math-response";
import { mathResponseDrill } from "@/lib/server/sat-math-content";
import { isMockExamRequestLimited } from "@/lib/server/mock-exams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return json({questions:mathResponseDrill.map(({id,category,skill,prompt})=>({id,category,skill,prompt}))});
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const address = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await isMockExamRequestLimited(address, "numeric-public:" + address)) return fail("Too many requests. Try again later.",429);
  try {
    const data = await body(req);
    if (!Array.isArray(data.responses) || data.responses.length !== mathInputQuestions.length)
      return fail("Submit exactly twelve numeric responses.",400);
    const legacyIds = new Set(mathInputQuestions.map(question => question.id));
    const bank = data.responses.every(item => item && legacyIds.has(item.id))
      ? mathInputQuestions
      : mathResponseDrill;
    return json(gradeMathResponses(data.responses, bank));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Unable to grade numeric responses.",400);
  }
}
