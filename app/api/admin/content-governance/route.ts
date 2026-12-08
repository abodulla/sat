import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { activeQuestions, questions } from "@/lib/questions";
import { activeMathResponseQuestions } from "@/lib/server/sat-math-content";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { summarizeContentGovernance } from "@/lib/domain/content-governance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Read-only, administrator-only aggregate report. No item-level content leaves the server. */
export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    return json({
      source: "platform-sat-practice-bank",
      generatedAt: new Date().toISOString(),
      summary: summarizeContentGovernance(questions),
      active: {
        choiceQuestions: activeQuestions.length,
        numericQuestions: activeMathResponseQuestions.length,
        legacyChoiceQuestions: questions.length - activeQuestions.length,
        skillsWithPractice: SAT_SKILLS.filter(skill =>
          activeQuestions.some(question => question.skill === skill.id),
        ).length,
      },
      limitations: [
        "Structural checks and declaration counts cover stored multiple-choice items. The active totals also show numeric-entry practice and skill coverage.",
        "Legacy choices are retained for compatibility and excluded from new sessions.",
        "A rights declaration is not proof of ownership or a valid license.",
        "No question text, answer keys, explanations, or learner data are returned.",
      ],
    });
  } catch {
    return fail("Content governance report temporarily unavailable.", 503);
  }
}
