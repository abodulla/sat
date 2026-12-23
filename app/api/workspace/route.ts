import { addsGeneratedStudyPlan } from "@/lib/domain/study-planning";
import { retainsPracticeHints } from "@/lib/domain/practice-reflection";
import { verifyPracticeChanges } from "@/lib/server/practice-receipts";
import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { getWorkspaceVersioned, saveWorkspaceVersioned } from "@/lib/server/workspaces";
import { ApplicationError } from "@/lib/server/errors";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import { parseImport } from "@/lib/core";
import { recordPlatformActivity } from "@/lib/server/platform-activity";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Not signed in.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    return json(await getWorkspaceVersioned(user.id));
  } catch {
    return fail("Cloud storage unavailable.", 503);
  }
}
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Not signed in.", 401);
    // A stale tab must never write to a different account after cookies change.
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    const input = await body(req, 2 * 1024 * 1024);
    // Every authenticated cloud write must prove which version it edited.
    // Older tabs without a revision must reload, never silently overwrite
    // SAT scores or unfinished exam progress saved from another device.
    if (!Object.hasOwn(input, "expectedRevision"))
      return fail("This SAT Studio tab is outdated. Export any unsaved work, then reload before saving.", 428);
    if (typeof input.expectedRevision !== "string")
      return fail("Invalid workspace revision.", 400);
    let data;
    try { data = parseImport(input.data); }
    catch { return fail("Invalid workspace data.",400); }
    const revision = await saveWorkspaceVersioned(user.id, data, input.expectedRevision, async (current, next) => {
      const existing=new Map<string,number>();
      for (const p of current.practices) existing.set(p.id,(existing.get(p.id)??0)+1);
      for (const p of next.practices) {
        const remaining=existing.get(p.id)??1;
        if(!remaining) throw new ApplicationError("Duplicate practice session.",400);
        existing.set(p.id,remaining-1);
      }
      const draft = current.activePractice;
      if (draft && (!retainsPracticeHints(draft,next.activePractice) ||
        !retainsPracticeHints(draft,next.practices.find(row=>row.id===draft.id))))
        throw new ApplicationError("New hints were used on another device. Reload before continuing.",409);
      await verifyPracticeChanges(user.id,current.practices,next.practices);
      if (JSON.stringify(next.activePractice)!==JSON.stringify(current.activePractice) && next.activePractice)
        await requireFeature(user,"practice.sets");
      if (user.role !== "student") {
        const learningKeys = ["practices", "tasks", "studyOptions", "mistakeReasons", "bookmarks", "activePractice", "geometry", "vocabulary", "conceptProgress", "lessonResume", "videoResume"] as const;
        if (learningKeys.some(key => JSON.stringify(current[key]) !== JSON.stringify(next[key])))
          throw new ApplicationError("Student study tools require a student account.", 403);
        return;
      }
      // Keep unrelated saves available when a pass expires. Compare with the
      // same record protected by the conditional write, never browser claims.
      if (JSON.stringify(current.vocabulary ?? []) !== JSON.stringify(next.vocabulary ?? []))
        await requireFeature(user, "study.vocabulary");
      if (addsGeneratedStudyPlan(current.tasks, next.tasks))
        await requireFeature(user, "study.adaptive", true);
    });
    await recordPlatformActivity("workspace-save").catch(() => {
      console.warn("Platform activity counter unavailable for workspace save.");
    });
    return json({ok:true,revision});
  } catch (error) {
    const denied = entitlementFailure(error);
    if (denied) return denied;
    return fail(error instanceof ApplicationError ? error.message :
      error instanceof TypeError ? error.message : "Cloud save temporarily unavailable.",
      error instanceof ApplicationError ? error.status :
      error instanceof TypeError ? 400 : 503);
  }
}
