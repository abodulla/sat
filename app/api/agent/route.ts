import { NextRequest } from "next/server";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  cloudEnabled, getWorkspace, hashToken, loggedInAccount, rateLimited,
} from "@/lib/cloud";
import { normalizeAgentInput } from "@/lib/domain/study-agent";
import { executeStudyAgent, studyAgentProvider } from "@/lib/server/study-agent";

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
  if (user && user.role !== "student" && user.role !== "instructor")
    return fail("Student or instructor workspace required.", 403);
  return json({
    signedIn: Boolean(user),
    modelConnected: Boolean(studyAgentProvider()),
    configuredCloud: cloudEnabled,
    requiresApprovalForChanges: true,
  });
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail(
      "Sign in to your cloud account before using the AI study agent.", 401,
    );
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (user.role !== "student" && user.role !== "instructor")
      return fail("Student or instructor workspace required.", 403);
    if (!studyAgentProvider()) return fail(
      "AI agent has no model connection. Configure Vercel AI Gateway or a provider API key.", 503,
    );
    const input = normalizeAgentInput(await body(req, 10_000));
    const limited = await rateLimited("study-agent:" + hashToken(user.id), 12, 3600);
    if (limited) return fail(
      "Your AI agent hourly limit is reached. Continue your existing study tasks.", 429,
    );
    // Re-read authoritative student data on every run, never accept a user ID,
    // progress summary, grades or notes supplied by the browser.
    const workspace = await getWorkspace(user.id);
    const reply = await executeStudyAgent(workspace, input, user.id);
    return json(reply);
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError ||
        error instanceof RangeError ||
        (error instanceof Error &&
          /^(Enter a study|Study goals|Start a new agent|Invalid agent|The agent conversation|Request too large)/.test(error.message)))
      return fail(error.message, 400);
    return fail(
      "The real AI agent could not finish this run. Your workspace was not changed. Check the AI Gateway connection or model credits.",
      503,
    );
  }
}
