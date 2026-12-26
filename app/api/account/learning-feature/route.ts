import type { NextRequest } from "next/server";
import { getWorkspace } from "@/lib/cloud";
import { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";
import { academicProgress } from "@/lib/domain/academic-progress";
import { studentAnalytics } from "@/lib/domain/student-analytics";
import { dueVocabularyCards } from "@/lib/domain/vocabulary";
import { entitlements } from "@/lib/server/entitlements";
import { commercialRequest } from "@/lib/server/entitlements/http";
import { EntitlementFailure, invalid } from "@/lib/server/entitlements/policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  return commercialRequest(request, {}, async (actor) => {
    if (actor.role !== "student")
      throw new EntitlementFailure(
        "role_forbidden",
        "Student access required.",
        403,
      );
    const search = request.nextUrl.searchParams;
    const feature = search.get("feature");
    if (
      feature !== "analytics.advanced" &&
      feature !== "mastery.recovery" &&
      feature !== "study.vocabulary"
    )
      return invalid("Choose a supported learning feature.");
    const range = search.get("range") ?? "all";
    const source = search.get("source") ?? "all";
    if (
      (range !== "all" && range !== "7" && range !== "30") ||
      (source !== "all" && source !== "practice" && source !== "sat-exam")
    )
      return invalid("Choose a supported analytics filter.");
    await entitlements.require(actor, feature);
    const workspace = await getWorkspace(actor.id);
    if (feature === "analytics.advanced") {
      const now = new Date();
      const analytics = studentAnalytics(workspace, range, source, now);
      const access = await entitlements.snapshot(actor);
      const progress = academicProgress(workspace, analytics.sessions, now, access.features["mastery.recovery"].allowed);
      return { feature, analytics, progress };
    }
    if (feature === "mastery.recovery")
      return { feature, cycles: masteryRecoveryCycles(workspace) };
    const cards = workspace.vocabulary ?? [];
    return { feature, cards, due: dueVocabularyCards(cards) };
  });
}
