import "server-only";
import { randomUUID } from "node:crypto";
import { isPrimaryAdminId } from "../domain/admin-access";
import {
  canRequestStaffRole,
  type StaffAccessRequest,
} from "../domain/staff-requests";
import { loggedInAccount } from "./auth/sessions";
import { adminFactor } from "./auth/admin-factor";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { kvCompareAndSet, kvGet } from "./storage";
import { ApplicationError } from "./errors";

export type InternalInvitation = {
  id: string;
  issuer: string;
  issuerGrant?: string;
  role: "student" | "instructor";
  expires: number;
  withdrawn?: boolean;
  /** A request consumes this exact invitation, including across cancellation and retry. */
  request?: string;
};
const primary = (id: string) =>
  isPrimaryAdminId(
    id,
    process.env.SAT_ADMIN_ACCOUNT_IDS,
    process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
  );
export const approvalRequired = (target: Account) =>
  Boolean(
    target.adminInvitation ||
    process.env.VERCEL ||
    process.env.SAT_STAGING === "1" ||
    process.env.SAT_REQUIRE_ADMIN_INVITATIONS === "1" ||
    process.env.SAT_ADMIN_TOTP_KEYS,
  );

async function eligible(invite: InternalInvitation, target: Account) {
  if (
    target.suspended || invite.withdrawn ||
    invite.expires <= Date.now() ||
    invite.issuer === target.id ||
    primary(invite.issuer) ||
    !target.emailVerifiedAt ||
    target.emailVerificationRequired ||
    (await resolvedAccountRole(target)) !== invite.role
  )
    return false;
  const issuer = await kvGet<Account>("user:" + invite.issuer);
  return Boolean(
    issuer && !issuer.suspended &&
    issuer.adminGrantNonce === invite.issuerGrant &&
    (await resolvedAccountRole(issuer)) === "admin",
  );
}

export async function candidateInvitation(account: Account) {
  const invite = account.adminInvitation;
  if (!invite || invite.request || !(await eligible(invite, account)))
    return null;
  return { id: invite.id, expires: invite.expires };
}

export async function inviteAdministrator(
  actor: Account,
  target: Account,
  input: Record<string, unknown>,
) {
  if (actor.id === target.id || primary(actor.id))
    throw new ApplicationError(
      "A different administrator must nominate the candidate. The primary administrator reviews the request.",
      403,
    );
  const role = await resolvedAccountRole(target);
  if (
    !canRequestStaffRole(role, "admin") ||
    !target.emailVerifiedAt ||
    target.emailVerificationRequired
  )
    throw new ApplicationError(
      "Select a verified student or instructor account.",
      403,
    );
  const current = target.adminInvitation;
  if ((current?.id ?? null) !== input.expected)
    throw new ApplicationError(
      "The invitation changed. Reload the account.",
      409,
    );
  const next = { ...target };
  if (input.action === "nominate") {
    if (
      current &&
      !current.withdrawn &&
      current.expires > Date.now() &&
      (!current.request || target.staffRequest?.status === "pending") &&
      (await eligible(current, target))
    )
      throw new ApplicationError("An invitation is already active.", 409);
    if (target.staffRequest?.status === "pending")
      throw new ApplicationError("Resolve the pending request first.", 409);
    next.adminInvitation = {
      id: randomUUID(),
      issuer: actor.id,
      ...(actor.adminGrantNonce ? { issuerGrant: actor.adminGrantNonce } : {}),
      role: role as "student" | "instructor",
      expires: Date.now() + 48 * 3600000,
    };
  } else if (
    input.action === "withdraw" &&
    current &&
    !current.withdrawn &&
    actor.id === current.issuer
  ) {
    next.adminInvitation = { ...current, withdrawn: true };
    if (
      current.request &&
      current.request === target.staffRequest?.requestId &&
      target.staffRequest.status === "pending"
    )
      next.staffRequest = {
        ...target.staffRequest,
        status: "cancelled",
        decidedAt: new Date().toISOString(),
      };
  } else throw new ApplicationError("Select your own active invitation.", 403);
  const currentActor = await loggedInAccount();
  if (
    currentActor?.id !== actor.id ||
    currentActor.role !== "admin" ||
    currentActor.adminGrantNonce !== actor.adminGrantNonce
  )
    throw new ApplicationError("Administrator access changed.", 403);
  if (!(await kvCompareAndSet("user:" + target.id, target, next)))
    throw new ApplicationError(
      "Account changed. Reload before continuing.",
      409,
    );
  return invitationSummary(next, actor.id);
}
export function invitationSummary(target: Account, actor: string) {
  const invite = target.adminInvitation;
  const inReview =
    !!invite?.request &&
    target.staffRequest?.requestId === invite.request &&
    target.staffRequest?.status === "pending";
  return {
    id: invite?.id ?? null,
    expires: invite?.expires,
    active:
      !!invite &&
      !invite.withdrawn &&
      invite.expires > Date.now() &&
      (!invite.request || inReview),
    mine: invite?.issuer === actor,
  };
}

export async function verifyPromotion(
  target: Account,
  reviewer: string,
  pending: StaffAccessRequest | null,
  reviewed: boolean,
) {
  if (!approvalRequired(target)) return;
  const invite = target.adminInvitation;
  if (
    !reviewed ||
    !invite?.request ||
    invite.issuer === reviewer ||
    pending?.role !== "admin" ||
    pending.status !== "pending" ||
    pending.requestId !== invite.request ||
    !(await eligible(invite, target))
  )
    throw new ApplicationError(
      "Review a current invitation accepted by the candidate in Staff Approvals.",
      403,
    );
  if (adminFactor(target.id) === false)
    throw new ApplicationError(
      "Provision the candidate’s authenticator before approval.",
      409,
    );
}
