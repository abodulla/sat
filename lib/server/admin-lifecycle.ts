import "server-only";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  appendAdminAudit,
  makeAdminAuditEntry,
  type AdminAuditEntry,
} from "../domain/admin-audit";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { fail, json } from "../http";
import type { AccountRole } from "../roles";
import type { Account } from "./auth/accounts";
import { checkPassword, hashToken } from "./auth/credentials";
import { emailRequestContext } from "./auth/email-policy";
import { requestPasswordReset } from "./auth/password-reset";
import { loggedInAccount } from "./auth/sessions";
import { kvCompareAndSet, kvDel, kvGet, kvSetNX, rateLimited } from "./storage";
import { requestAddress } from "./request-address";

export async function recordDeniedPromotion(
  actor: Account,
  requested: unknown,
) {
  if (
    (requested !== "admin" && requested !== "instructor") ||
    actor.role === requested ||
    (requested === "instructor" && actor.role === "admin")
  )
    return;
  const key = "admin-denials:v1";
  const role = actor.role ?? "student";
  const entry = makeAdminAuditEntry(
    randomUUID(),
    new Date().toISOString(),
    actor.id,
    role,
    role,
    ["denied-promotion"],
  );
  entry.reason = "Denied self-promotion to " + requested;
  // Keep failed requests outside the account revision and permission log.
  // They must not invalidate a legitimate staff review or evict its evidence.
  await retryAtomicUpdate<AdminAuditEntry[], void>(
    () => kvGet<AdminAuditEntry[]>(key),
    (current) => ({
      next: [entry, ...(current ?? [])].slice(0, 250),
      result: undefined,
    }),
    (old, next) => (old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next)),
  );
}
export async function deniedPromotions() {
  return (await kvGet<AdminAuditEntry[]>("admin-denials:v1")) ?? [];
}

export async function sensitiveLifecycle(
  req: NextRequest,
  actor: Account,
  target: Account,
  role: AccountRole,
  action: "recovery" | "export" | "delete",
  input: Record<string, unknown>,
  primary: boolean,
) {
  if (action === "recovery" && target.emailVerificationRequired)
    return fail(
      "Verify the registered inbox before administrative recovery.",
      409,
    );
  if (action !== "recovery" && !primary)
    return fail("Primary administrator required.", 403);
  if (
    input.confirmed !== true ||
    input.confirmEmail !== target.email ||
    typeof input.reason !== "string" ||
    input.reason.trim().length < 5 ||
    input.reason.length > 240
  )
    return fail("Confirm the account email, action and reason.", 400);
  if (await rateLimited("admin-confirm:" + actor.id, 12, 300))
    return fail("Try again in five minutes.", 429);
  if (
    typeof input.password !== "string" ||
    input.password.length > 128 ||
    !(await checkPassword(input.password, actor.passwordHash))
  )
    return fail("Administrator identity could not be confirmed.", 403);
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== "admin")
    return fail("Reopen your account.", 403);
  const at = new Date().toISOString();
  const entry = makeAdminAuditEntry(randomUUID(), at, actor.id, role, role, [
    action,
  ]);
  entry.reason = input.reason;
  entry.outcome =
    action === "delete"
      ? "Identity deleted"
      : action === "export"
        ? "Account export generated"
        : "Recovery requested";
  const key = "user:" + target.id;
  const adminAudit = appendAdminAudit(target.adminAudit, entry);
  // Remove credentials and identifiers together. Retain an inert ID so old
  // memberships, work and accounting records can never attach to a new login.
  const next: Account =
    action === "delete"
      ? {
          id: target.id,
          createdAt: target.createdAt,
          deletedAt: at,
          email: "",
          name: "Deleted account",
          passwordHash: "",
          suspended: true,
          role: "student",
          sessionVersion: (target.sessionVersion ?? 0) + 1,
          adminGrantNonce: randomUUID(),
          adminAudit,
        }
      : { ...target, adminAudit };
  if (!(await kvCompareAndSet(key, target, next)))
    return fail("The account changed. Review it again.", 409);
  if (action === "delete") {
    try {
      const emailKey = "email:" + hashToken(target.email);
      if ((await kvGet(emailKey)) === target.id) await kvDel(emailKey);
    } catch {
      return json({
        outcome:
          "Identity deleted. The email reservation could not be released.",
        receipt: entry.id,
      });
    }
  } else if (action === "export") {
    return json({
      outcome: entry.outcome,
      receipt: entry.id,
      record: {
        generatedAt: at,
        id: target.id,
        email: target.email,
        name: target.name,
        createdAt: target.createdAt,
        emailVerifiedAt: target.emailVerifiedAt,
        role,
        staffExpiresAt: target.staffExpiresAt,
        preferredExam: target.preferredExam,
        workspaceExperience: target.workspaceExperience,
        suspended: !!target.suspended,
        extendedPracticeTime: !!target.extendedPracticeTime,
        decisions: adminAudit.map(
          ({ at, changedFields, beforeRole, afterRole, outcome }) => ({
            at,
            changedFields,
            beforeRole,
            afterRole,
            outcome,
          }),
        ),
      },
    });
  } else {
    let outcome: string;
    try {
      const result = await requestPasswordReset(
        target.email,
        requestAddress(req),
        emailRequestContext(req),
        { id: target.id, entry: entry.id },
      );
      outcome =
        result.emailDelivery === "local-outbox"
          ? "Link saved to local mailbox"
          : "Link accepted by mail provider";
    } catch {
      outcome = "Delivery unconfirmed";
    }
    await retryAtomicUpdate<Account, void>(
      () => kvGet<Account>(key),
      (account) => {
        const item = account?.adminAudit?.find((e) => e.id === entry.id);
        if (!account || !item || item.outcome !== "Recovery requested")
          return { result: undefined };
        item.outcome = outcome;
        return { next: account, result: undefined };
      },
      (old, value) => kvCompareAndSet(key, old, value),
    );
    if (outcome === "Delivery unconfirmed")
      return fail("Recovery recorded. Delivery could not be confirmed.", 503);
    return json({ outcome, receipt: entry.id });
  }
  return json({ outcome: entry.outcome, receipt: entry.id });
}
