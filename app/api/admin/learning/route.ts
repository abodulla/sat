import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { learningReport } from "@/lib/server/learning-analytics";

export async function GET(req: Request) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your workspace.", 409);
    const query = new URL(req.url).searchParams;
    const days = Number(query.get("days") ?? 30);
    const cohort = query.get("cohort") ?? "all";
    if (
      [...query.keys()].some((k) => k !== "days" && k !== "cohort") ||
      ![7, 30, 90].includes(days) ||
      (cohort !== "all" && cohort !== "assignment" && cohort !== "assessment")
    )
      return fail("Choose a supported period and activity type.", 400);
    const report = await learningReport(days, cohort);
    const fresh = await loggedInAccount();
    if (fresh?.id !== actor.id || fresh.role !== "admin")
      return fail("Account changed.", 403);
    return json(report);
  } catch {
    return fail("Learning analytics are unavailable.", 503);
  }
}
