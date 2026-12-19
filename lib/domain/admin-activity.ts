import type { AccountRole } from "../roles.ts";

export type RoleAuditChange = {
  id: string;
  at: string;
  actorId: string;
  beforeRole: AccountRole;
  afterRole: AccountRole;
  reason?: string;
  outcome?: string;
  changedFields: readonly (
    | "denied-promotion"
    | "export"
    | "delete"
    | "suspend"
    | "reinstate"
    | "signout"
    | "recovery"
    | "role"
    | "name"
    | "extended-time-approved"
    | "extended-time-revoked"
  )[];
};
export type ActivityAccount = {
  id: string;
  name: string;
  adminAudit?: readonly RoleAuditChange[];
};
export type AdminActivityEvent = {
  id: string;
  at: string;
  targetName: string;
  actorRef: string;
  beforeRole: AccountRole;
  afterRole: AccountRole;
  reason?: string;
  outcome?: string;
  changedFields: (
    | "denied-promotion"
    | "export"
    | "delete"
    | "suspend"
    | "reinstate"
    | "signout"
    | "recovery"
    | "role"
    | "name"
    | "extended-time-approved"
    | "extended-time-revoked"
  )[];
};
/** Only use persisted server-created audit records. The UI never derives role
 * changes from user-controlled flags or guesses about account activity.
 */
export function summarizeAdminActivity(
  accounts: readonly ActivityAccount[],
  canManageAdmins: boolean,
  limit = 8,
) {
  const validRoles: AccountRole[] = [
    "student",
    "instructor",
    "admin",
    "center",
    "parent",
  ];
  const events: AdminActivityEvent[] = accounts.flatMap((account) =>
    (account.adminAudit ?? []).flatMap((change) => {
      if (
        !change ||
        typeof change.id !== "string" ||
        typeof change.at !== "string" ||
        !Number.isFinite(Date.parse(change.at)) ||
        typeof change.actorId !== "string" ||
        !validRoles.includes(change.beforeRole) ||
        !validRoles.includes(change.afterRole) ||
        !Array.isArray(change.changedFields)
      )
        return [];
      if (
        !canManageAdmins &&
        (change.beforeRole === "admin" || change.afterRole === "admin")
      )
        return [];
      const changedFields = change.changedFields.filter(
        (
          field,
        ): field is
          | "denied-promotion"
          | "export"
          | "delete"
          | "suspend"
          | "reinstate"
          | "signout"
          | "recovery"
          | "role"
          | "name"
          | "extended-time-approved"
          | "extended-time-revoked" =>
          field === "denied-promotion" ||
          field === "export" ||
          field === "delete" ||
          field === "suspend" ||
          field === "reinstate" ||
          field === "signout" ||
          field === "recovery" ||
          field === "role" ||
          field === "name" ||
          field === "extended-time-approved" ||
          field === "extended-time-revoked",
      );
      if (!changedFields.length) return [];
      return [
        {
          id: change.id,
          at: change.at,
          targetName: account.name,
          actorRef: change.actorId.slice(0, 8),
          beforeRole: change.beforeRole,
          afterRole: change.afterRole,
          changedFields,
          reason: change.reason,
          outcome: change.outcome,
        },
      ];
    }),
  );
  events.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  const max = Math.max(0, Math.min(30, Math.trunc(limit)));
  return { events: events.slice(0, max), scannedChangeCount: events.length };
}

export function accessEventLabel(field: string) {
  switch (field) {
    case "denied-promotion":
      return "Self-promotion denied";
    case "export":
      return "Account export generated";
    case "delete":
      return "Account identity deleted";
    case "suspend":
      return "Access suspended";
    case "reinstate":
      return "Access restored";
    case "signout":
      return "Sessions revoked";
    case "recovery":
      return "Recovery requested";
  }
}

export function accountAction(change: {
  changedFields: readonly string[];
  beforeRole: string;
  afterRole: string;
}) {
  return change.changedFields
    .map((field) => {
      if (field === "role")
        return "Role: " + change.beforeRole + " → " + change.afterRole;
      if (field === "name") return "Display name updated";
      if (field === "extended-time-approved") return "Extra time approved";
      if (field === "extended-time-revoked") return "Extra time revoked";
      return accessEventLabel(field) ?? field.replaceAll("-", " ");
    })
    .join(" · ");
}
export function accountEvent(
  id: string,
  change: RoleAuditChange,
): import("./permissions.ts").PermissionEvent {
  const fields = change.changedFields;
  const outcome = fields.includes("denied-promotion")
    ? "Denied"
    : fields.includes("role")
      ? change.afterRole === "student" || change.beforeRole === "admin"
        ? "Revoked"
        : "Approved"
      : fields.some((f) =>
            ["suspend", "signout", "extended-time-revoked", "delete"].includes(
              f,
            ),
          )
        ? "Revoked"
        : fields.some((f) =>
              ["extended-time-approved", "reinstate"].includes(f),
            )
          ? "Approved"
          : "Modified";
  return {
    id: change.id,
    at: Date.parse(change.at),
    actor: change.actorId.slice(0, 12),
    record: "Account " + id.slice(0, 12),
    action: accountAction(change),
    reason: change.reason?.trim() || "No reason recorded",
    outcome,
    detail: change.outcome,
  };
}
