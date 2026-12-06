import { NextResponse } from "next/server";
import { EXAM_BLUEPRINTS, examQuestionCoverage } from "@/lib/domain/exam-blueprints";
import { satExamMathInputQuestions } from "@/lib/domain/math-response";
import { activeQuestions } from "@/lib/questions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const blueprints = EXAM_BLUEPRINTS.map((blueprint) => {
    const coverage = examQuestionCoverage(
      blueprint,
      activeQuestions,
      satExamMathInputQuestions,
    );
    return {
      ...blueprint,
      coverage,
      availableInStudio: blueprint.id === "sat" && coverage.questionCountReady,
    };
  });

  return NextResponse.json({
    blueprints,
    practiceAvailable: ["compact-32-question", "sat-length-98-question-nonadaptive"],
  });
}
