import type { Classroom, ClassroomSubmission } from "../academy.ts";
import type { CenterScope, Duty } from "./center-management.ts";
import { ApplicationError } from "../server/errors.ts";

export const teachingScopes = ["co-teacher", "grading", "attendance"] as const;
export type TeachingScope = (typeof teachingScopes)[number];
export const teachingActions = {
  "co-teacher": "Read class announcements and publish new ones",
  grading: "Read submitted work and assess it with the classroom rubric",
  attendance: "See enrolled names and mark attendance without private notes",
};
export const staffActions = {
  enrollment: "See enrolled and waiting learners and decide join requests",
  attendance: "See enrolled names and mark attendance without private notes",
  schedule: "Read, add, change and remove classroom sessions",
};
export type Window = {
  startsAt?: number;
  expiresAt?: number;
  reviewAt?: number;
  remindedAt?: number;
  reviewVersion?: string;
  expiredAt?: number;
};
export type TeachingGrant = Window & {
  id: string;
  staffId: string;
  scopes: TeachingScope[];
  accepted: boolean;
};
export type GradeWork = Pick<
  ClassroomSubmission,
  "id" | "studentName" | "correct" | "total" | "teacherRubric"
> & { title: string; answers: { prompt: string; answer: string }[] };
export type TeachingView = Window & {
  roomId: string;
  name: string;
  instructor: string;
  id: string;
  scopes: TeachingScope[];
  accepted: boolean;
  work?: {
    revision: string;
    posts?: { title: string; body: string }[];
    submissions?: GradeWork[];
    members?: { id: string; name: string }[];
    marks?: { studentId: string; date: string; status: string }[];
  };
};
export type ReviewItem = Window & {
  id: string;
  roomId: string;
  roomName: string;
  recipient: string;
  kind: "Teaching" | "Staff" | "Management" | "Administration";
  accepted: boolean;
  scopes: readonly (
    TeachingScope | CenterScope | Duty | "triage" | "reports"
  )[];
};
export type PermissionsView = {
  serverTime: number;
  rooms: { id: string; name: string; revision: string }[];
  incoming: TeachingView[];
  issued: ReviewItem[];
};
export const reviewReasons = [
  "Responsibilities confirmed",
  "Change in duties",
  "Coverage no longer needed",
  "Assignment ended",
  "Access no longer appropriate",
] as const;
export type PermissionEvent = {
  id: string;
  at: number;
  actor: string;
  record: string;
  action: string;
  detail?: string;
  reason: string;
  outcome:
    | "Approved"
    | "Denied"
    | "Modified"
    | "Withdrawn"
    | "Expired"
    | "Revoked"
    | "Pending"
    | "Retained"
    | "Due";
};
// In-app reminders open seven days before review, or on activation for shorter cycles.
export const reviewLead = 7 * 86400000;
export function reminderTime(g: Window) {
  return g.reviewAt === undefined
    ? undefined
    : Math.max(g.startsAt ?? 0, g.reviewAt - reviewLead);
}
export function remind(g: Window, now: number) {
  if (
    !activeAt(g, now) ||
    !g.reviewAt ||
    g.remindedAt === g.reviewAt ||
    now < reminderTime(g)!
  )
    return false;
  g.remindedAt = g.reviewAt;
  return true;
}
export function activeAt(grant: Window, now = Date.now()) {
  return (
    !grant.expiredAt &&
    (grant.startsAt === undefined || grant.startsAt <= now) &&
    (grant.expiresAt === undefined || now < grant.expiresAt)
  );
}
export function windowFor(
  input: Record<string, unknown>,
  now = Date.now(),
  limit?: number,
): Window {
  function date(key: string) {
    const n = input[key];
    if (n === undefined) return undefined;
    if (
      typeof n !== "number" ||
      !Number.isSafeInteger(n) ||
      n < 1 ||
      n > 8640000000000000
    )
      throw new ApplicationError("Enter a valid date and time.");
    return n;
  }
  const startsAt = date("startsAt") ?? now;
  const expiresAt = date("expiresAt") ?? limit;
  if (
    expiresAt !== undefined &&
    (expiresAt <= Math.max(now, startsAt) ||
      (limit !== undefined && expiresAt > limit))
  )
    throw new ApplicationError(
      "Expiration must follow activation and stay within classroom access.",
    );
  const reviewAt =
    date("reviewAt") ??
    (Math.max(now, startsAt) + 90 * 86400000 < (expiresAt ?? 8640000000000000)
      ? Math.max(now, startsAt) + 90 * 86400000
      : undefined);
  if (
    reviewAt !== undefined &&
    (reviewAt <= Math.max(now, startsAt) || reviewAt >= (expiresAt ?? Infinity))
  )
    throw new ApplicationError(
      "Choose a future review after activation and before expiration.",
    );
  return { startsAt, expiresAt, reviewAt };
}
export function grantDates({
  startsAt,
  expiresAt,
  reviewAt,
  remindedAt,
  expiredAt,
  reviewVersion,
}: Window) {
  return {
    startsAt,
    expiresAt,
    reviewAt,
    remindedAt,
    expiredAt,
    reviewVersion,
  };
}
export function permissionEvent(
  actor: string,
  record: string,
  action: string,
  outcome: PermissionEvent["outcome"],
  reason: string,
  at = Date.now(),
): PermissionEvent {
  return {
    id: crypto.randomUUID(),
    at,
    actor: actor.slice(0, 12),
    record,
    action,
    outcome,
    reason,
  };
}
export function recordChange(
  room: Classroom,
  actor: string,
  id: string,
  action: string,
  outcome: PermissionEvent["outcome"],
  reason: string,
  at = Date.now(),
) {
  const event = permissionEvent(
    actor,
    "Class " + room.id.slice(0, 12) + " / " + id.slice(0, 12),
    action,
    outcome,
    reason,
    at,
  );
  if (actor === "System") event.id = [id, outcome, at].join("-");
  room.permissionHistory = [event, ...(room.permissionHistory ?? [])].slice(
    0,
    300,
  );
}
// Clock events and their deduplication markers commit in the same classroom CAS.
// Authorization itself compares the deadline on every operation, even before a sweep.
export function reconcilePermissions(room: Classroom, now = Date.now()) {
  let changed = false;
  function check(grant: Window, id: string, kind: string, accepted: boolean) {
    if (grant.expiredAt !== undefined) return;
    if (grant.expiresAt !== undefined && grant.expiresAt <= now) {
      grant.expiredAt = grant.expiresAt;
      recordChange(
        room,
        "System",
        id,
        kind,
        "Expired",
        "Permission deadline reached",
        grant.expiresAt,
      );
      changed = true;
    } else if (accepted && remind(grant, now)) {
      recordChange(
        room,
        "System",
        id,
        kind + " review",
        "Due",
        now < grant.reviewAt!
          ? "Upcoming permission review"
          : "Scheduled permission review",
        now,
      );
      changed = true;
    }
  }
  const management = room.centerManagement;
  if (management?.status === "active") {
    // Previously granted access also enters the review cycle.
    const approved = Date.parse(management.instructorApprovedAt);
    if (
      management.reviewAt === undefined &&
      management.expiresAt === undefined &&
      Number.isFinite(approved)
    ) {
      management.reviewAt = approved + 90 * 86400000;
      changed = true;
    }
    check(management, management.revision, "Center management", true);
  }
  for (const g of room.centerStaff ?? []) {
    if (
      g.reviewAt === undefined &&
      g.expiresAt === undefined &&
      g.startsAt === undefined
    ) {
      g.reviewAt = now + 90 * 86400000;
      changed = true;
    }
    check(g, g.id, "Staff duties", g.accepted);
  }
  for (const g of room.teachingGrants ?? [])
    check(g, g.id, "Teaching duties", g.accepted);
  return changed;
}
export function endStaffDuties(room: Classroom, actor: string, reason: string) {
  for (const g of room.centerStaff ?? [])
    if (!g.expiredAt)
      recordChange(room, actor, g.id, "Staff duties", "Revoked", reason);
  delete room.centerStaff;
}
export function filterHistory(
  events: PermissionEvent[],
  filters: Record<"actor" | "record" | "reason" | "date" | "outcome", string>,
) {
  return events.filter(
    (event) =>
      ["actor", "record", "reason", "outcome"].every((k) => {
        const key = k as "actor" | "record" | "reason" | "outcome";
        return event[key]
          .toLowerCase()
          .includes(filters[key].toLowerCase().trim());
      }) &&
      (!filters.date ||
        new Date(event.at).toISOString().slice(0, 10) === filters.date),
  );
}
