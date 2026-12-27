import { observeGeneration, claimGeneration, confirmActor, checkStudyWindow } from "@/lib/server/ai-requests";
import { restrictedStudyRequest, studyRestriction } from "@/lib/domain/study-safety";
import { entitlements, entitlementActor } from "@/lib/server/entitlements";
import { entitlementFailure } from "@/lib/server/entitlements/http";
import { NextRequest } from "next/server";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  cloudEnabled, getWorkspace, loggedInAccount,
} from "@/lib/cloud";
import { normalizeAgentInput } from "@/lib/domain/study-agent";
import { executeStudyAgent, studyAgentProvider, verifyAgentEvidence } from "@/lib/server/study-agent";
import { canUseStudyAgent } from "@/lib/roles";
import { ApplicationError } from "@/lib/server/errors";
import { authorizeStudyFeature } from "@/lib/server/student-entitlements";
import { logServiceWarning } from "@/lib/server/service-monitoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Status never discloses credentials or private workspace content. */
export async function GET(req: NextRequest) {
  const user = await loggedInAccount();
  if (user) {
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
  }
  if (user && !canUseStudyAgent(user.role))
    return fail("Student or instructor workspace required.", 403);
  const revision = req.headers.get("x-sat-proposal");
  if (revision !== null) {
    if (!user || req.headers.get("x-sat-account") !== user.id) return fail("Reopen your workspace.", 409);
    if (!/^[0-9a-f]{64}$/.test(revision)) return fail("Invalid proposal.", 400);
    try {
      await checkStudyWindow(user);
      await verifyAgentEvidence(user, revision);
      return json({ current: true });
    } catch (error) {
      if (error instanceof ApplicationError) return fail(error.message, error.status);
      return fail("Unable to check the proposal. Try again.", 503);
    }
  }
  return json({
    signedIn: Boolean(user),
    modelConnected: Boolean(studyAgentProvider()),
    configuredCloud: cloudEnabled,
    requiresApprovalForChanges: true,
  });
}

export async function POST(req:NextRequest) {
  return observeGeneration("agent",generate(req));
}

async function generate(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail(
      "Sign in to your cloud account before using the AI study agent.", 401,
    );
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (!canUseStudyAgent(user.role))
      return fail("Student or instructor workspace required.", 403);
    await checkStudyWindow(user);
    const access = await authorizeStudyFeature(user, "agent");
    if (!studyAgentProvider()) return fail(
      "AI agent has no model connection. Configure Vercel AI Gateway or a provider API key.", 503,
    );
    let input, operation:unknown;
    try {
      const {requestId,...raw}=await body(req, 10_000);
      operation=requestId;
      input=normalizeAgentInput(raw);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Invalid agent request.", 400);
    }
    if (restrictedStudyRequest(input.goal, input.history)) return fail(studyRestriction, 403);
    await claimGeneration(user,"agent",operation);
    await access.consume();
    // Re-read authoritative student data on every run, never accept a user ID,
    // progress summary, grades or notes supplied by the browser.
    const workspace = await getWorkspace(user.id);
    const confirmAccess = async () => {
      await confirmActor(user);
      await access.confirm();
    };
    const { reply, revision, additionalUsage } = await executeStudyAgent(
      workspace, input, user, confirmAccess,
    );
    await confirmAccess();
    await entitlements.require(entitlementActor(user), "ai.tutoring", {
      consume: true, additionalUsage,
    });
    return json({ ...reply, revision });
  } catch (error) {
    const denied = entitlementFailure(error);
    if (denied) return denied;
    if (error instanceof ApplicationError) return fail(error.message, error.status);
    logServiceWarning("study-agent-request-failed");
    return fail(
      "The real AI agent could not finish this run. Your workspace was not changed. Check the AI Gateway connection or model credits.",
      503,
    );
  }
}
