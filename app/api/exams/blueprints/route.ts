import { NextResponse } from "next/server";
import { EXAM_BLUEPRINTS, examQuestionCoverage } from "@/lib/domain/exam-blueprints";
import { activeMathResponseQuestions } from "@/lib/server/sat-math-content";
import { activeQuestions } from "@/lib/questions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const blueprints = EXAM_BLUEPRINTS.map((blueprint) => {
    const coverage = examQuestionCoverage(
      blueprint,
      activeQuestions,
      activeMathResponseQuestions,
    );
    return {
      ...blueprint,
      coverage,
      availableInStudio: blueprint.id === "sat" && coverage.questionCountReady,
    };
  });

  return NextResponse.json({
    blueprints,
    practiceAvailable: [
      "compact-32-question",
      "compact-32-question-adaptive-difficulty",
      "sat-length-98-question-nonadaptive",
      "sat-length-98-question-adaptive-difficulty",
    ],
  });
}
