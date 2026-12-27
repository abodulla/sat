import { recordUsage, efficiencyFacts } from "@/lib/server/provider-cost";
import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { kvGet, loggedInAccount, rateLimited } from "@/lib/cloud";
import { observeGeneration, claimGeneration, confirmActor } from "@/lib/server/ai-requests";
import { ApplicationError } from "@/lib/server/errors";
import type { Account } from "@/lib/server/auth/accounts";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { authorizeStudyFeature } from "@/lib/server/student-entitlements";
import {
  familyViewCurrent,
  listConsent,
  type ConsentView,
} from "@/lib/server/consent-links";
import { englishInstruction, tutorChatProvider, usableModelText } from "@/lib/domain/ai-provider";
import type { Cases } from "@/lib/domain/cases";
import type { SiteCalendar } from "@/lib/domain/room-reservations";
import {
  permitsDraft,
  draftTasks,
  teachingTopics,
  type DraftKind,
} from "@/lib/domain/assistant";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const denied = () =>
  new ApplicationError(
    "This information is unavailable. Refresh the workspace.",
    403,
  );

// The provider gets only server-selected numbers or controlled categories. The
// equality stamp and subject identifiers never leave the application.
async function context(
  user: Account,
  kind: DraftKind,
  raw: Record<string, unknown>,
) {
  if (kind === "family") {
    const list = await listConsent("parent", user);
    const child: ConsentView | undefined = list.links.find(
      (record) => record.id === raw.subject,
    );
    if (
      !child?.progress ||
      child.status !== "approved" ||
      !(await familyViewCurrent(user, [child]))
    )
      throw denied();
    const p = child.progress;
    if (p.recordedTests === undefined && p.practiceSessions === undefined)
      throw denied();
    const facts = {
      recordedTests: p.recordedTests,
      latestScore: p.latestScore?.score,
      examAccuracy: p.examAccuracy,
      practiceSessions: p.practiceSessions,
      completedTasks: p.tasksCompleted,
      openTasks: p.tasksOpen,
    };
    return {
      facts,
      stamp: [child.requestedAt, child.updatedAt, child.permissions],
    };
  }
  if (kind === "rooms") {
    const data = await kvGet<SiteCalendar>("center-rooms:v1:" + user.id);
    if (!data?.rooms.length) throw denied();
    return {
      facts: {
        rooms: data.rooms.map((r) => ({
          capacity: r.capacity,
          stepFree: r.accessible,
          reservations: data.bookings.filter(
            (b) => b.roomId === r.id && b.end > Date.now(),
          ).length,
        })),
      },
      stamp: data,
    };
  }
  if (kind === "case" || kind === "quality") {
    const cases = (await kvGet<Cases>("beta-cases:v1")) ?? [];
    if (kind === "quality")
      return {
        facts: {
          providerUsage: await efficiencyFacts(),
          closedCases: cases.filter((c) => c.status === "closed").length,
          totalCases: cases.length,
          awaitingReview: cases.filter((c) => c.status === "review").length,
          returnedForRevision: cases.filter((c) =>
            c.history.some((h) => h.action === "return"),
          ).length,
        },
      };
    const item = cases.find(
      (c) =>
        c.id === raw.subject &&
        c.assigned === user.id &&
        c.status === "assigned" &&
        c.owner !== user.id,
    );
    if (!item) throw denied();
    return {
      facts: {
        kind: item.kind,
        actions: item.history.map((h) => h.action).slice(-20),
        requiresSecondReviewer: item.kind !== "support",
      },
      stamp: item.revision,
    };
  }
  if (user.role === "instructor" && (kind === "lesson" || kind === "quiz") && raw.classroom !== undefined)
    return (await import("@/lib/server/class-workshop")).teachingContext(user, raw);
  const topic = teachingTopics.find((t) => raw.topic === t);
  if (!topic) throw new ApplicationError("Select a teaching topic.");
  return { facts: { topic } };
}

export async function POST(req:NextRequest) {
  return observeGeneration("drafts",generate(req));
}

async function generate(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== user.id)
      return fail("Account changed.", 409);
    const raw = await body(req, 2000);
    const kind = raw.kind;
    if (!permitsDraft(user.role ?? "", kind)) throw denied();
    if (raw.confirmed !== true || !raw.requestId)
      return fail("Confirm generation first.", 400);
    const provider = tutorChatProvider(process.env);
    if (process.env.SAT_ENABLE_ROLE_DRAFTS !== "1" || !provider)
      return fail(
        "AI drafts are unavailable. Continue with the manual tools on this page.",
        503,
      );
    if (await rateLimited("draft-attempts:" + user.id, 30, 3600))
      return fail("Request limit reached. Try later.", 429);
    const before = await context(user, kind, raw);
    await claimGeneration(user, "draft", raw.requestId);
    const access = user.role === "instructor"
      ? await authorizeStudyFeature(user, "tutor")
      : undefined;
    await access?.consume();
    if(kind==="family" && JSON.stringify(before)!==JSON.stringify(await context(await confirmActor(user),kind,raw))) throw denied();
    const response = await fetch(provider.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + provider.token,
      },
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      body: JSON.stringify({
        model: provider.model,
        max_tokens: 550,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "SAT Studio draft for human review. Use plain text, no links, no contact information and no claims of taking actions. Use only the given facts. " + englishInstruction + " " +
              draftTasks[kind],
          },
          { role: "user", content: JSON.stringify(before.facts) },
        ],
      }),
    });
    const payload = response.ok ? await response.json() : null;
    const reply = payload?.choices?.[0]?.message?.content;
    if (
      !usableModelText(reply) ||
      reply.trim().length < 10 ||
      /https?:\/\/|www\.|[\w.-]+@[\w.-]+/i.test(reply)
    )
      return fail(
        "No usable draft was returned. Please continue manually.",
        503,
      );
    await recordUsage("drafts",provider.model,payload);
    const current = await confirmActor(user);
    if (
      JSON.stringify(before) !==
      JSON.stringify(await context(current, kind, raw))
    )
      throw denied();
    if (access) {
      await access.confirm();
      await requireFeature(current, "ai.tutoring", true);
    }
    return json({ draft: reply.trim().slice(0, 4000) });
  } catch (error) {
    if (error instanceof ApplicationError)
      return fail(error.message, error.status);
    return (
      entitlementFailure(error) ??
      fail("Draft service unavailable. No changes were made.", 503)
    );
  }
}
