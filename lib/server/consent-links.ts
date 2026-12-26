import "server-only";
import {appendDecision} from "./permission-history";
import {permissionEvent} from "../domain/permissions";
import { placementFor } from "./center-management";
import {canReport} from "../domain/center-management";
import type {Classroom} from "../academy";
import {centerRestricted} from "../domain/center-review";
import { kvGet, kvSetNX, kvCompareAndSet, rateLimited } from "./storage";
import { writeFamilyGrant } from "./family-updates";
import { accountForEmail } from "./auth/accounts";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { ApplicationError } from "./errors";
import {
  canApproveConsent,
  canRequestConsent,
  MAX_LINKS,
  nextConsentStatus,
  parentProgressSummary,
  consentReminderAvailableAt,
  reserveConsentReminder,
  sharingHistory, recordSharing, validExpiry, type SharingExpiry, type SharingEvent, guardianPermissions, guardianScopes, validPermissions, privatePermissions, sharedProgress, type GuardianPermissions, type GuardianScope,
  type ConsentIndexEntry,
  type ConsentKind,
  type ConsentRecord,
} from "../domain/consent-links";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { platformLoginUrl, sendPlatformEmail } from "./auth/email-verification";
import { getWorkspace } from "./workspaces";
import { getRoomForUser, userClassrooms } from "../classrooms";
import {
  centerRoomSummary,
  parentAssignmentSummaries,
  parentClassroomUpdates,
  type ParentAssignmentSummary,
  type CenterRoomSummary,
} from "../domain/consent-summaries";

const key = (kind: ConsentKind, targetId: string) =>
  "consent-links:v1:" + kind + ":" + targetId;
const indexKey = (kind: ConsentKind, actorId: string) =>
  "consent-requests:v1:" + kind + ":" + actorId;
const allowedId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(value);
const normalizeEmail = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 180;
function isRequester(kind: ConsentKind, role: string) {
  return kind === "parent" ? role === "parent" : role === "center";
}
function isTarget(kind: ConsentKind, role: string) {
  return canApproveConsent(kind, role);
}
async function updateList<T, R>(
  keyName: string,
  change: (items: T[]) => { next?: T[]; result: R },
  notifyParent?: string,
) {
  return retryAtomicUpdate<T[], R>(
    () => kvGet<T[]>(keyName),
    (old) => change(old ?? []),
    (old, next) =>
      old === null
        ? kvSetNX(keyName, next)
        : notifyParent ? writeFamilyGrant(keyName, old, next, notifyParent)
        : kvCompareAndSet(keyName, old, next),
  );
}
async function accountForId(id: string): Promise<Account | null> {
  const account = await kvGet<Account>("user:" + id);
  return account&&!account.suspended&&!centerRestricted(account)
    ? { ...account, role: await resolvedAccountRole(account) }
    : null;
}
async function approvedLink(
  kind: ConsentKind,
  targetId: string,
  actorId: string,
) {
  return Boolean(await approvedRecord(kind, targetId, actorId));
}
export async function approvedRecord(
  kind: ConsentKind,
  targetId: string,
  actorId: string,
) {
  const [list, target, actor] = await Promise.all([
    kvGet<ConsentRecord[]>(key(kind, targetId)),
    accountForId(targetId),
    accountForId(actorId),
  ]);
  if (
    !target ||
    !actor ||
    !canRequestConsent(kind, actor.role ?? "", target.role ?? "")
  )
    return null;
  return (
    list?.find(
      (item) => item.actorId === actorId && item.status === "approved",
    ) ?? null
  );
}
/** Recheck after the last asynchronous read, including other siblings' projections. */
export async function stillShared(kind:ConsentKind,actorId:string,link:Pick<ConsentView, "id" | "requestedAt" | "updatedAt" | "permissions" | "classrooms">) {
  const grant=await approvedRecord(kind,link.id,actorId);
  if(!grant || grant.requestedAt!==link.requestedAt || grant.updatedAt!==link.updatedAt) return false;
  const allowed=guardianPermissions(grant);
  if(kind==="center"){
    const rooms=await Promise.all((link.classrooms??[]).map(item=>kvGet<Classroom>("academy-room:"+item.id)));
    return (await Promise.all(rooms.map(async (room, index) => {
      if (!room || room.teacherId !== link.id || !canReport(room, actorId)) return false;
      const { branch } = await placementFor(actorId, room.id);
      // Reject stale snapshots, including changed release status and enrollment.
      const saved = link.classrooms![index];
      return JSON.stringify(centerRoomSummary(room, saved.instructorName, branch)) === JSON.stringify(saved);
    }))).every(Boolean);
  }
  return guardianScopes.every(scope=>!link.permissions?.[scope] || allowed[scope]);
}
/** A parent can revalidate the displayed grants without repeatedly reading
 * learner workspaces, classrooms, or the full progress projection. */
export async function familyViewCurrent(account: Account, links: unknown) {
  if (account.role !== "parent")
    throw new ApplicationError("Guardian access required.", 403);
  if (!Array.isArray(links) || !links.length || links.length > MAX_LINKS.parent ||
    links.some(link => !link || !allowedId(link.id) ||
      typeof link.requestedAt !== "string" || typeof link.updatedAt !== "string" ||
      !validPermissions(link.permissions)))
    throw new ApplicationError("Invalid family view.", 400);
  const current=await Promise.all(links.map(link=>approvedRecord("parent",link.id,account.id)));
  const now=Date.now();
  return current.every((grant,i)=>{
    const link=links[i];
    if(!grant || grant.requestedAt!==link.requestedAt || grant.updatedAt!==link.updatedAt)return false;
    const allowed=guardianPermissions(grant,now);
    return guardianScopes.every(scope=>!link.permissions[scope]||allowed[scope]);
  });
}
/** Authorization only: callers receive no learner data or sharing details. */
export async function hasApprovedParentConsent(
  parentId: string,
  studentId: string,
): Promise<boolean> {
  if (!allowedId(parentId) || !allowedId(studentId)) return false;
  return Boolean(await approvedRecord("parent", studentId, parentId));
}
/** Minimal recipient picker for consent-scoped gifting; no learning data is loaded. */
export async function listApprovedParentRecipients(
  parentId: string,
): Promise<{ id: string; name: string }[]> {
  if (!allowedId(parentId)) return [];
  const parent = await accountForId(parentId);
  if (parent?.role !== "parent") return [];
  const entries =
    (await kvGet<ConsentIndexEntry[]>(indexKey("parent", parentId))) ?? [];
  const ids = [
    ...new Set(
      entries.flatMap((entry) => (entry.targetId ? [entry.targetId] : [])),
    ),
  ];
  const recipients = await Promise.all(
    ids.map(async (id) => {
      const student = await accountForId(id);
      if (!student || !(await approvedRecord("parent", id, parentId)))
        return null;
      return { id: student.id, name: student.name };
    }),
  );
  return recipients.flatMap((recipient) => (recipient ? [recipient] : []));
}
export async function hasApprovedCenterConsent(
  centerId: string,
  instructorId: string,
): Promise<boolean> {
  if (!allowedId(centerId) || !allowedId(instructorId)) return false;
  return Boolean(await approvedRecord("center", instructorId, centerId));
}
async function sendConsentInvitation(
  kind: ConsentKind,
  target: Account,
  ip: string,
  actorId: string,
) {
  const [latest,actor,recipient]=await Promise.all([
    kvGet<ConsentRecord[]>(key(kind,target.id)),accountForId(actorId),accountForId(target.id)
  ]);
  if(!latest?.some(r=>r.actorId===actorId&&r.status==="pending") ||
      !actor||!recipient||!canRequestConsent(kind,actor.role??"",recipient.role??"")||recipient.email!==target.email)
    throw new ApplicationError("The connection has changed.",409);
  const link = platformLoginUrl();
  const isCenter = kind === "center";
  const subject = isCenter
    ? "A learning center wants to connect on SAT Studio"
    : "A parent requested SAT progress access";
  const description = isCenter
    ? "A learning center wants to connect so it can propose classes. Connecting shares no classroom data. You approve each classroom and its permissions separately."
    : "A parent requested a connection. You choose whether to share scores, activity, attendance and calendar data. Assignment details are shared only if you separately allow them.";
  await sendPlatformEmail(
    {
      to: target.email,
      subject,
      text: `${description} Sign in to review or decline this request: ${link} No access is granted until you approve it.`,
      html: `<p>${description}</p><p><a href="${link}">Sign in to review or decline</a></p><p>No access is granted until you approve it.</p>`,
    },
    ip,
  );
}

/** Requester can only address a registered account by email, not by guessed id.
 * On an unknown email we give the same neutral response and keep no target id.
 */
export async function requestConsent(
  kind: ConsentKind,
  actor: Account,
  rawEmail: unknown,
  ip = "unknown",
) {
  if (!isRequester(kind, actor.role ?? ""))
    throw new ApplicationError(
      "This account cannot send that invitation.",
      403,
    );
  const email = normalizeEmail(rawEmail);
  if (!validEmail(email))
    throw new ApplicationError("Enter a valid email address.", 400);
  if (email === actor.email.toLowerCase())
    throw new ApplicationError("You cannot invite your own account.", 400);
  if (await rateLimited("consent-request:" + kind + ":" + actor.id, 12, 86400))
    throw new ApplicationError("Too many requests. Try again later.", 429);
  const targetId = (await accountForEmail(email))?.id;
  const target = targetId ? await accountForId(targetId) : null;
  const active = Boolean(
    target && canRequestConsent(kind, actor.role ?? "", target.role ?? ""),
  );
  const at = new Date().toISOString();
  await updateList<ConsentIndexEntry, null>(indexKey(kind, actor.id), (old) => {
    const prior = old.find((item) => item.requestedEmail === email);
    // If an invitation was sent before this address had an account,
    // an explicit retry may link it after the account is registered.
    // No approval is implied by updating the request index.
    if (prior && active && !prior.targetId)
      return {
        next: old.map((item) =>
          item.requestedEmail === email
            ? { ...item, targetId: target!.id, requestedAt: at }
            : item,
        ),
        result: null,
      };
    if (prior) return { result: null };
    if (old.length >= MAX_LINKS[kind])
      throw new ApplicationError("Your invitation list is full.", 400);
    return {
      next: [
        ...old,
        {
          requestedEmail: email,
          requestedAt: at,
          ...(active ? { targetId: target!.id } : {}),
        },
      ],
      result: null,
    };
  });
  let created = false;
  if (active) {
    created = await updateList<ConsentRecord, boolean>(
      key(kind, target!.id),
      (old) => {
        const prior = old.find((item) => item.actorId === actor.id);
        // A target's refusal is authoritative; sending another request does not
        // undo their decline, revocation or withdrawal.
        if (prior) return { result: false };
        if (old.length >= 50)
          throw new ApplicationError(
            "This account is not accepting new invitations.",
            400,
          );
        return {
          next: [
            ...old,
            {
              actorId: actor.id,
              status: "pending",
              requestedAt: at,
              updatedAt: at,
              lastEmailAttemptAt: at,
            },
          ],
          result: true,
        };
      },
    );
  }
  if (active && created) {
    try {
      await sendConsentInvitation(kind, target!, ip, actor.id);
    } catch {
      // Delivery is best-effort. The request remains visible in the target
      // workspace and an email failure must never alter consent state.
      console.warn("Consent invitation email was not delivered.");
    }
  }
  return {
    message:
      "If that account can receive requests, the invitation will appear in its workspace.",
  };
}

/** Pending-only, requester-owned reminders. CAS reserves the attempt before delivery. */
export async function resendConsent(
  kind: ConsentKind,
  actor: Account,
  targetId: unknown,
  ip = "unknown",
) {
  if (!isRequester(kind, actor.role ?? ""))
    throw new ApplicationError(
      "Only the requester may resend an invitation.",
      403,
    );
  if (!allowedId(targetId))
    throw new ApplicationError("Choose a valid invitation.", 400);
  const index = await kvGet<ConsentIndexEntry[]>(indexKey(kind, actor.id));
  if (!index?.some((entry) => entry.targetId === targetId))
    throw new ApplicationError("Invitation not found.", 404);
  const target = await accountForId(targetId);
  if (!target || !canRequestConsent(kind, actor.role ?? "", target.role ?? ""))
    throw new ApplicationError("This invitation is no longer available.", 409);
  if (await rateLimited("consent-reminder:" + kind + ":" + actor.id, 12, 86400))
    throw new ApplicationError(
      "Too many reminder attempts. Try again tomorrow.",
      429,
    );
  const at = new Date().toISOString();
  await updateList<ConsentRecord, null>(key(kind, targetId), (old) => {
    const prior = old.find((item) => item.actorId === actor.id);
    if (!prior) throw new ApplicationError("Invitation not found.", 404);
    if (prior.status !== "pending")
      throw new ApplicationError(
        "Only pending invitations can be resent.",
        409,
      );
    let next: ConsentRecord;
    try {
      next = reserveConsentReminder(prior, at);
    } catch {
      throw new ApplicationError(
        "Wait at least one minute before resending this invitation.",
        429,
      );
    }
    return {
      next: old.map((item) => (item.actorId === actor.id ? next : item)),
      result: null,
    };
  });
  const current = (await kvGet<ConsentRecord[]>(key(kind, targetId)))?.find(
    (item) => item.actorId === actor.id,
  );
  if (current?.status !== "pending")
    throw new ApplicationError(
      "This invitation has changed. Refresh to see the current decision.",
      409,
    );
  try {
    await sendConsentInvitation(kind, target, ip, actor.id);
    return {
      emailSent: true,
      message:
        "Invitation reminder sent. The recipient must still approve access.",
    };
  } catch {
    console.warn("Consent reminder email was not delivered.");
    return {
      emailSent: false,
      message:
        "The reminder email could not be sent. The pending request is still available in the recipient's workspace.",
    };
  }
}

/** Only the student may change individual permissions on an approved parent link. */
export async function setParentSharing(
  actor: Account,
  requesterId: unknown,
  share: unknown,
  scope: unknown = "assignments",
  expiresAt?: unknown,
  expected?: unknown,
) {
  if (actor.role !== "student")
    throw new ApplicationError(
      "Only the student can change sharing.",
      403,
    );
  if (!allowedId(requesterId) || typeof share !== "boolean" || !guardianScopes.includes(scope as GuardianScope))
    throw new ApplicationError(
      "Choose a valid parent and sharing preference.",
      400,
    );
  if (!(await approvedRecord("parent", actor.id, requesterId)))
    throw new ApplicationError(
      "This approved parent connection is no longer available.",
      409,
    );
  await updateList<ConsentRecord, null>(key("parent", actor.id), (old) => {
    const prior = old.find((item) => item.actorId === requesterId);
    if (!prior || prior.status !== "approved")
      throw new ApplicationError(
        "This connection has changed. Refresh and try again.",
        409,
      );
    if (expected !== undefined && expected !== prior.updatedAt)
      throw new ApplicationError("Sharing changed. Review the latest permissions.",409);
    const at = Date.now();
    const category = scope as GuardianScope;
    const expires = {...prior.expires};
    delete expires[category];
    if (expiresAt !== undefined) {
      if (!share || !validExpiry(expiresAt,at)) throw new ApplicationError("Choose a future sharing deadline.",400);
      expires[category] = expiresAt;
    }
    const allowed = guardianPermissions(prior,at);
    const permissions = {...allowed,[category]:share};
    const next = recordSharing(prior,{...prior,permissions,expires,shareAssignments:permissions.assignments},
      {at,action:share?"enabled":"disabled",scope:category,until:expires[category]});
    // A re-grant after expiry also starts a fresh audience. Unrelated
    // changes (including a future deadline) must preserve other features.
    if (!share || !allowed[category]) {
      if (scope === "calendar" || scope === "assignments") next.meetingEpoch = crypto.randomUUID();
      if (scope === "calendar") next.calendarEpoch = crypto.randomUUID();
      if (scope === "activity") next.activityEpoch = crypto.randomUUID();
    }
    return {
      next: old.map((item) => (item.actorId === requesterId ? next : item)),
      result: null,
    };
  }, requesterId);
  await appendDecision(permissionEvent(actor.id,"parent link "+actor.id.slice(0,12)+"/"+requesterId.slice(0,12),"Guardian sharing",share?"Modified":"Revoked","Student changed "+String(scope)+" sharing"));
  return {
    message: scope === "assignments"
      ? share
        ? "Assignment summaries are now shared with this parent. Numeric results also require score sharing."
        : "Assignment sharing is off. Other sharing permissions are unchanged."
      : "Sharing preference updated.",
  };
}

/** Unknown-email invitations disclose no account identity. They can be
 * discarded only by the requester who saved the pending address.
 */
export async function forgetUnavailableConsent(
  kind: ConsentKind,
  actor: Account,
  rawEmail: unknown,
) {
  if (!isRequester(kind, actor.role ?? ""))
    throw new ApplicationError("Access denied.", 403);
  const email = normalizeEmail(rawEmail);
  if (!validEmail(email))
    throw new ApplicationError("Enter a valid email address.", 400);
  return updateList<ConsentIndexEntry, boolean>(
    indexKey(kind, actor.id),
    (old) => {
      const pending = old.find(
        (item) => item.requestedEmail === email && !item.targetId,
      );
      if (!pending) return { result: false };
      return { next: old.filter((item) => item !== pending), result: true };
    },
  );
}

/** Remove an inactive request from the sender's list; retain the target's decision. */
export async function forgetInactiveConsent(
  kind: ConsentKind,
  actor: Account,
  targetId: unknown,
) {
  if (!isRequester(kind, actor.role ?? ""))
    throw new ApplicationError("Access denied.", 403);
  if (!allowedId(targetId))
    throw new ApplicationError("Choose a valid connection.", 400);
  const current = (await kvGet<ConsentRecord[]>(key(kind, targetId)))?.find(
    (item) => item.actorId === actor.id,
  );
  if (!current) throw new ApplicationError("Connection not found.", 404);
  if (current.status === "pending" || current.status === "approved")
    throw new ApplicationError(
      "Withdraw this invitation or connection before removing it from the list.",
      409,
    );
  return updateList<ConsentIndexEntry, boolean>(
    indexKey(kind, actor.id),
    (old) => ({
      next: old.filter((item) => item.targetId !== targetId),
      result: old.some((item) => item.targetId === targetId),
    }),
  );
}

/** Target approval and withdrawal both use the same authoritative per-target
 * CAS record. A parent/center can never send an approve instruction.
 */
export async function decideConsent(
  kind: ConsentKind,
  actor: Account,
  input: {
    action: "approve" | "decline" | "revoke" | "withdraw";
    requesterId?: unknown;
    targetId?: unknown;
    permissions?: unknown;
    expires?: unknown;
    expected?:unknown;
    shareAssignments?: unknown;
  },
) {
  const fromTarget = input.action !== "withdraw";
  if (fromTarget && !isTarget(kind, actor.role ?? ""))
    throw new ApplicationError(
      "Only the invited student or instructor can decide this request.",
      403,
    );
  if (!fromTarget && !isRequester(kind, actor.role ?? ""))
    throw new ApplicationError(
      "Only the requester may withdraw this connection.",
      403,
    );
  const targetId = fromTarget ? actor.id : input.targetId;
  const requesterId = fromTarget ? input.requesterId : actor.id;
  if (!allowedId(targetId) || !allowedId(requesterId))
    throw new ApplicationError("Choose a valid connection.", 400);
  if (fromTarget) {
    const requester = await accountForId(requesterId);
    if (!requester || !isRequester(kind, requester.role ?? ""))
      throw new ApplicationError("The requester is no longer eligible.", 403);
  }
  const result = await updateList<ConsentRecord, string>(key(kind, targetId), (old) => {
    const prior = old.find((item) => item.actorId === requesterId);
    if (!prior) throw new ApplicationError("Connection was not found.", 404);
    if (input.expected !== undefined && prior.updatedAt !== input.expected)
      throw new ApplicationError("Connection changed. Refresh first.",409);
    let next: ConsentRecord;
    try {
      next = nextConsentStatus(
        prior,
        input.action,
        new Date().toISOString(),
        fromTarget,
      );
    } catch {
      throw new ApplicationError(
        "This invitation has changed. Refresh before trying again.",
        409,
      );
    }
    if (kind === "parent" && input.action === "approve") {
      if (input.permissions !== undefined && !validPermissions(input.permissions))
        throw new ApplicationError("Review your sharing preferences.", 400);
      next.permissions = input.permissions ?? {...privatePermissions, assignments:input.shareAssignments === true};
      next.shareAssignments = next.permissions.assignments;
      if (input.expires !== undefined) {
        if (!input.expires || typeof input.expires !== "object" || Array.isArray(input.expires))
          throw new ApplicationError("Check the sharing deadlines.",400);
        next.expires = {};
        for (const [key,until] of Object.entries(input.expires)) {
          const scope = key as GuardianScope;
          if (!guardianScopes.includes(scope) || !next.permissions[scope] || !validExpiry(until))
            throw new ApplicationError("Choose future deadlines for shared categories only.",400);
          next.expires[scope] = until;
        }
      }
    }
    if(kind==="parent") recordSharing(prior,next,{at:Date.now(),action:next.status,
      shared:guardianScopes.filter(scope=>next.permissions?.[scope])});
    return {
      next: old.map((item) => (item.actorId === requesterId ? next : item)),
      result: next.status,
    };
  }, kind === "parent" ? requesterId : undefined);
  const outcome={approve:"Approved",decline:"Denied",withdraw:"Withdrawn",revoke:"Revoked"} as const;
  await appendDecision(permissionEvent(actor.id,kind+" link "+targetId.slice(0,12)+"/"+requesterId.slice(0,12),"Connection",outcome[input.action],fromTarget?"Recipient decision":"Requester withdrawal"));
  return result;
}
export type ParentSummary = ReturnType<typeof sharedProgress>;
export type { CenterRoomSummary } from "../domain/consent-summaries";
export type ConsentView = {
  id: string;
  email: string;
  name?: string;
  status: string;
  requestedAt: string;
  updatedAt?: string;
  resendAvailableAt?: string | null;
  shareAssignments?: boolean;
  permissions?: GuardianPermissions;
  expires?: SharingExpiry;
  history?: SharingEvent[];
  reminderDue?:boolean;
  scoreReminder?: number;
  classDates?:{room:string;title:string;startsAt:string}[];
  updates?:{id:string;title:string;body:string;at:string}[];
  attendance?: {roomName:string;date:string;status:string}[];
  progress?: ParentSummary;
  classrooms?: CenterRoomSummary[];
  assignments?: ParentAssignmentSummary[];
};
/** Retain a deliberately small aggregate surface for center management. No
 * individual grades, student names, responses, classroom codes or files are included.
 */
async function visibleCenterRooms(
  teacher: Account,
  centerId: string,
): Promise<CenterRoomSummary[]> {
  const list = (await userClassrooms(teacher)).filter(
    (item) => item.role === "teacher",
  );
  const details = await Promise.all(
    list.map(async (item) => {
      try {
        const { room, role } = await getRoomForUser(item.id, teacher);
        if (role !== "teacher" || !canReport(room,centerId)) return null;
        return centerRoomSummary(room, teacher.name, (await placementFor(centerId, room.id)).branch);
      } catch (error) {
        if (
          (error instanceof ApplicationError && error.status === 403) ||
          (error instanceof Error &&
            ["Classroom not found.", "Invalid classroom."].includes(
              error.message,
            ))
        )
          return null;
        throw error;
      }
    }),
  );
  // Always recheck permission after gathering aggregate data. A revoked
  // instructor consent must never leave a stale response visible.
  if (!(await approvedLink("center", teacher.id, centerId))) return [];
  return details.flatMap((item) => (item ? [item] : []));
}

export async function visibleParentRooms(student: Account) {
  const rooms = (await userClassrooms(student)).filter(
    (item) => item.role === "student",
  );
  const details = await Promise.all(
    rooms.map(async (entry) => {
      try {
        const { room, role } = await getRoomForUser(entry.id, student);
        return role === "student" ? room : null;
      } catch (error) {
        if (
          (error instanceof ApplicationError && error.status === 403) ||
          (error instanceof Error &&
            ["Classroom not found.", "Invalid classroom."].includes(
              error.message,
            ))
        )
          return null;
        throw error;
      }
    }),
  );
  return details.flatMap((room) => room?.members.some(m=>m.id===student.id) ? [room] : []);
}

export async function listConsent(kind: ConsentKind, user: Account) {
  if (isTarget(kind, user.role ?? "")) {
    const list = (await kvGet<ConsentRecord[]>(key(kind, user.id))) ?? [];
    const links = await Promise.all(
      list.slice(-50).map(async (item) => {
        const account = await accountForId(item.actorId);
        if (!account || !isRequester(kind, account.role ?? "")) return null;
        return {
          id: account.id,
          email: account.email,
          name: account.name,
          status: item.status,
          requestedAt: item.requestedAt,
          updatedAt: item.updatedAt,
          ...(kind === "parent"
            ? {
                expires:item.expires, history:sharingHistory(item),
                permissions: guardianPermissions(item),
                shareAssignments: guardianPermissions(item).assignments,
              }
            : {}),
        } satisfies ConsentView;
      }),
    );
    return {
      view: "incoming" as const,
      kind,
      links: links.flatMap((item) => (item ? [item] : [])),
    };
  }
  if (!isRequester(kind, user.role ?? ""))
    throw new ApplicationError(
      "This connection workspace is not available to your role.",
      403,
    );
  const list =
    (await kvGet<ConsentIndexEntry[]>(indexKey(kind, user.id))) ?? [];
  const links = await Promise.all(
    list.map(async (entry) => {
      if (!entry.targetId)
        return {
          id: "",
          email: entry.requestedEmail,
          status: "unavailable",
          requestedAt: entry.requestedAt,
        } satisfies ConsentView;
      const target = await accountForId(entry.targetId);
      if (!target || !isTarget(kind, target.role ?? "")) return null;
      const current = (
        await kvGet<ConsentRecord[]>(key(kind, target.id))
      )?.find((item) => item.actorId === user.id);
      if (!current) return null;
      const base = {
        id: target.id,
        email: entry.requestedEmail,
        status: current.status,
        requestedAt: current.requestedAt,
        updatedAt: current.updatedAt,
        ...(current.status === "pending"
          ? { resendAvailableAt: consentReminderAvailableAt(current) }
          : {}),
      };
      if (current.status !== "approved") return base satisfies ConsentView;
      if (kind === "parent") {
        const allowed = guardianPermissions(current);
        const [data, rooms] = await Promise.all([
          allowed.activity || allowed.calendar || allowed.scores ? getWorkspace(target.id) : undefined,
          allowed.assignments || allowed.attendance || allowed.calendar ? visibleParentRooms(target) : [],
        ]);
        // Delay projection until all sibling reads and grant checks have settled.
        // A deadline during another learner's read removes just that category.
        return {
          ...base,
          project(fresh: ConsentRecord, now: number): ConsentView {
            const permissions = guardianPermissions(fresh, now);
            for (const scope of guardianScopes) permissions[scope] &&= allowed[scope];
            const classDates=permissions.calendar?rooms.flatMap(r=>(r.events??[]).map(e=>({room:r.name,title:e.title,startsAt:e.startsAt}))):undefined;
            const updates = parentClassroomUpdates(rooms, target.id, permissions, now);
            const assignments = permissions.assignments
              ? parentAssignmentSummaries(rooms, target.id, now).map(item => permissions.scores
                ? item : {...item, correct:null, total:null, accuracy:null})
              : undefined;
            const attendance = permissions.attendance
              ? rooms.flatMap(room => (room.attendance ?? [])
                .filter(mark => mark.studentId === target.id)
                .map(({date,status}) => ({roomName:room.name, date, status})))
              : undefined;
            return {
              ...base, name: target.name,
              progress: data ? sharedProgress(parentProgressSummary(data, now), permissions) : {},
              permissions, expires:fresh.expires, history:sharingHistory(fresh, now),
              reminderDue:permissions.scores && !!fresh.scoreReminder && fresh.scoreReminder <= now,
              scoreReminder:permissions.scores ? fresh.scoreReminder : undefined,
              shareAssignments:permissions.assignments, assignments, attendance,classDates,...(updates.length?{updates}:{}),
            };
          },
        };
      }
      const classrooms = await visibleCenterRooms(target, user.id);
      if (!(await approvedLink(kind, target.id, user.id))) return null;
      return { ...base, name: target.name, classrooms } satisfies ConsentView;
    }),
  );
  const confirmed = await Promise.all(links.map(async item => {
    if (!item || item.status !== "approved") return item;
    if ("project" in item) {
      const grant = await approvedRecord("parent", item.id, user.id);
      if (!grant || grant.requestedAt !== item.requestedAt || grant.updatedAt !== item.updatedAt)
        return null;
      return { item, grant };
    }
    return await stillShared(kind, user.id, item) ? item : null;
  }));
  // A slow sibling's final account lookup can straddle a withdrawal for a
  // faster sibling. Re-read just the authoritative grants after the lookups
  // settle, then project every learner at the same time for expiry checks.
  const checked = await Promise.all(confirmed.map(async entry => {
    if (!entry || !("grant" in entry) || confirmed.length === 1) return entry;
    const records = await kvGet<ConsentRecord[]>(key("parent", entry.item.id));
    const current = records?.find(record => record.actorId === user.id);
    return current?.status === "approved" &&
      current.requestedAt === entry.grant.requestedAt &&
      current.updatedAt === entry.grant.updatedAt
      ? { item: entry.item, grant: current }
      : null;
  }));
  const visible: ConsentView[] = [];
  const now = Date.now();
  for (const entry of checked) {
    if (entry) visible.push("grant" in entry ? entry.item.project(entry.grant, now) : entry);
  }
  return { view: "outgoing" as const, kind, links: visible };
}

/** A meeting exposes a classroom association and a date. Both grants must
 * remain current. A new request must never revive an old reservation. */
export async function meetingConsent(parentId: string, studentId: string) {
  if (!allowedId(parentId) || !allowedId(studentId)) return null;
  const grant = await approvedRecord("parent", studentId, parentId);
  if (!grant) return null;
  const allowed = guardianPermissions(grant);
  return allowed.calendar && allowed.assignments ? (grant.meetingEpoch ?? grant.requestedAt) : null;
}

export async function delegationConsent(centerId: string, instructorId: string) {
  if (!allowedId(centerId) || !allowedId(instructorId)) return null;
  return (await approvedRecord("center", instructorId, centerId))?.requestedAt ?? null;
}

// Only schedule the trigger. The in-app notification reads the live score
// projection on delivery and never stores or replays an earlier score.
export async function scheduleScoreReminder(actor:Account,id:unknown,at:unknown,expected:unknown) {
  if(actor.role!=="parent" || !allowedId(id) || !(await approvedRecord("parent",id,actor.id)))
    throw new ApplicationError("Guardian connection required.",403);
  return updateList<ConsentRecord,{message:string}>(key("parent",id),old=>{
    const prior=old.find(link=>link.actorId===actor.id);
    if(!prior || !guardianPermissions(prior).scores) throw new ApplicationError("Scores are private.",403);
    if(prior.updatedAt!==expected) throw new ApplicationError("Sharing changed. Refresh first.",409);
    if(at!==null && !validExpiry(at)) throw new ApplicationError("Choose a future reminder time.",400);
    const next=recordSharing(prior,{...prior,scoreReminder:at??undefined},{action:"reminder",at:Date.now(),until:at??undefined});
    return {next:old.map(item=>item===prior?next:item),result:{message:at?"Score reminder scheduled.":"Reminder cleared."}};
  },actor.id);
}
