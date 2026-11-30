import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { questions } from "@/lib/questions";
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
      limitations: [
        "This audit checks stored structure and declared rights metadata only.",
        "A rights declaration is not proof of ownership or a valid license.",
        "No question text, answer keys, explanations, or learner data are returned.",
      ],
    });
  } catch {
    return fail("Content governance report temporarily unavailable.", 503);
  }
}
