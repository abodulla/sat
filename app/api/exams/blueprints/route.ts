import { NextResponse } from "next/server";
import { EXAM_BLUEPRINTS, examQuestionCoverage } from "@/lib/domain/exam-blueprints";
import { questions } from "@/lib/questions";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
 const payload=EXAM_BLUEPRINTS.map(blueprint=>({
  ...blueprint, coverage:examQuestionCoverage(blueprint,questions),
  availableInStudio:blueprint.id==="sat" && examQuestionCoverage(blueprint,questions).questionCountReady
 }));
 return NextResponse.json({blueprints:payload,practiceAvailable:["compact-32-question","sat-length-98-question-nonadaptive"]});
}
