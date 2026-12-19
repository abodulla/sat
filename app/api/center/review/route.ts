import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { loggedInAccount, kvGet, rateLimited, type Account } from "@/lib/cloud";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { kvCompareAndSet } from "@/lib/server/storage";
import { body, fail, json, sameOrigin } from "@/lib/http";
import type {
  CenterDecision,
  CenterReviewView,
} from "@/lib/domain/center-review";
export const dynamic = "force-dynamic";
const fields = [
  "organization",
  "coordinator",
  "documentation",
  "preference",
] as const;
function project(account: Account, admin: boolean): CenterReviewView {
  const review = account.centerReview;
  const details: CenterReviewView["details"] = {};
  if (account.setup?.role === "center") {
    for (const field of fields) details[field] = account.setup[field];
  }
  return {
    status: review?.status ?? "existing",
    revision: review?.revision ?? "existing",
    at: review?.at ?? account.createdAt,
    note: review?.note ?? "",
    disputed: Boolean(review?.disputedReviewer),
    submitted: review?.status==="pending" && Boolean(review.history.length),
    details,
    ...(admin ? { history: review?.history ?? [] } : {}),
  };
}
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount({ centerReview: true });
    if (!actor || !["admin", "center"].includes(actor.role ?? ""))
      return fail("Center or administrator access required.", 403);
    const admin = actor.role === "admin";
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    const id = req.nextUrl.searchParams.get("target") ?? actor.id;
    if ((!admin && id !== actor.id) || !/^([a-f0-9-]{36})$/i.test(id))
      return fail("Choose an authorized center.", 403);
    const center = await kvGet<Account>("user:" + id);
    if (
      !center ||
      center.id !== id ||
      (await resolvedAccountRole(center)) !== "center" ||
      center.emailVerificationRequired
    )
      return fail("Verified account required.", 403);
    const current = project(center, admin);
    if (req.method === "GET") return json(current);
    const input = await body(req, 3072);
    if (input.expected !== current.revision)
      return fail("Record changed. Review the latest submission.", 409);
    if (await rateLimited("center-review:" + actor.id, admin ? 160 : 20, 3600))
      return fail("Try again later.", 429);
    const next = { ...center };
    let status: CenterDecision,
      note = "";
    if (admin) {
      if (actor.id === id || actor.id === center.centerReview?.disputedReviewer || input.confirmed !== true)
        return fail("Independent review required.", 403);
      const action = input.action;
      if (
        action !== "approved" &&
        action !== "rejected" &&
        action !== "suspended"
      )
        return fail("Choose a review decision.", 400);
      if (
        (action === "suspended" &&
          !["existing", "approved"].includes(current.status)) ||
        (action === "rejected" && current.status !== "pending") ||
        (action === "approved" && current.status === "rejected") ||
        action === current.status
      )
        return fail("Review the current status.", 409);
      if (
        action === "approved" &&
        (!center.emailVerifiedAt ||
          !current.details.coordinator ||
          !current.details.documentation)
      )
        return fail(
          "Verify email, responsible staff and documentation before approval.",
          409,
        );
      note = typeof input.note === "string" ? input.note.trim() : "";
      if (note.length < 5 || note.length > 240 || /[\x00-\x1f]/.test(note))
        return fail("Provide a short decision note for the center.", 400);
      status = action;
      // Sessions from before a suspension may not revive when access returns.
      if (status === "suspended")
        next.sessionVersion = (center.sessionVersion ?? 0) + 1;
    } else {
      if (current.status === "pending" && center.centerReview?.history.length)
        return fail("Wait for the administrator to review this submission.",409);
      if (!["pending","rejected"].includes(current.status) || input.action !== "submit")
        return fail("Administrator review required.", 403);
      const details: CenterReviewView["details"] = {};
      for (const field of fields) {
        const value = input[field];
        if (
          typeof value !== "string" ||
          value.length > 100 ||
          /[\x00-\x1f]/.test(value)
        )
          return fail("Check the center details.", 400);
        details[field] = value.trim();
      }
      if (!details.documentation || !details.coordinator)
        return fail(
          "Enter the responsible staff member and document title.",
          400,
        );
      next.setup = {
        ...center.setup,
        ...details,
        role: "center",
        stage: center.setup?.stage ?? "complete",
        revision: (center.setup?.revision ?? 0) + 1,
      };
      if(input.dispute===true && current.status!=="rejected")return fail("Only a returned decision can be disputed.",409);
      status = "pending";
    }
    const at = new Date().toISOString();
    next.centerReview = {
      status,
      note,
      at,
      ...(!admin && input.dispute===true ? {disputedReviewer:center.centerReview?.history.at(-1)?.actor} : {}),
      revision: randomUUID(),
      history: [
        ...(center.centerReview?.history ?? []),
        { status, at, actor: actor.id },
      ].slice(-50),
    };
    if (!(await kvCompareAndSet("user:" + id, center, next)))
      return fail("Account changed. Refresh the record.", 409);
    return json(project(next, admin));
  } catch {
    return fail("Center review is unavailable. Retry.", 503);
  }
}
export { handle as GET, handle as POST };
