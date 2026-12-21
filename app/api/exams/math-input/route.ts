import { catalogExclusions } from "@/lib/server/catalog-review";
import { NextRequest } from "next/server";
import { requestAddress } from "@/lib/server/request-address";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { gradeMathResponses, mathInputQuestions } from "@/lib/domain/math-response";
import { mathResponseDrill } from "@/lib/server/sat-math-content";
import { isMockExamRequestLimited } from "@/lib/server/mock-exams";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try{
    const holds=await catalogExclusions();
    if(mathResponseDrill.some(q=>holds.has("question:"+q.id)))
      return fail("Numeric practice is under review. Try again later.",503);
    return json({questions:mathResponseDrill.map(({id,category,skill,prompt})=>({id,category,skill,prompt}))});
  }catch{return fail("Numeric practice is temporarily unavailable.",503);}
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  const address = requestAddress(req);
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
