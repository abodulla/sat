import {
  activeAt,
  permissionEvent,
  remind,
  reviewReasons,
  windowFor,
  type PermissionEvent,
  type Window,
} from "./permissions.ts";
import { reject } from "../server/errors.ts";

export const responsibilities = {
  triage:
    "Prioritize open support cases by category and age. No names, messages or case decisions.",
  reports:
    "Download aggregate case counts by category and status. No individual case data.",
};
export type Scope = keyof typeof responsibilities;
export type Grant = Window & {
  id: string;
  staffId: string;
  recipient: string;
  scopes: Scope[];
  expiresAt: number;
  reason: string;
  previewUntil?: number;
};
export type Priority = { priority: "Normal" | "High"; version: string };
export type Register = {
  grants: Grant[];
  events: PermissionEvent[];
  priorities: Record<string, Priority>;
};
export type CoverageView = {
  serverTime: number;
  manager: boolean;
  grants: Omit<Grant, "staffId">[];
  work: Partial<Record<Scope, string>>;
  queue?: ({ id: string; kind: string; createdAt: string } & Priority)[];
};
export function scopesFor(
  value: unknown,
  allowed: readonly string[] = Object.keys(responsibilities),
): Scope[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    new Set(value).size !== value.length ||
    value.some((v) => !allowed.includes(v))
  )
    reject("Select only available responsibilities.");
  return value;
}
export function decision(
  book: Register,
  by: string,
  id: string,
  action: string,
  outcome: PermissionEvent["outcome"],
  reason: string,
  at = Date.now(),
) {
  book.events.unshift(
    permissionEvent(
      by,
      "Administration " + id.slice(0, 12),
      action,
      outcome,
      reason,
      at,
    ),
  );
  book.events.length = Math.min(book.events.length, 500);
}
export function sweep(book: Register, now: number) {
  let changed = false;
  book.grants = book.grants.filter((g) => {
    if (
      g.expiresAt <= now ||
      (g.previewUntil !== undefined && g.previewUntil <= now)
    ) {
      decision(
        book,
        "System",
        g.id,
        g.previewUntil ? "Coverage preview" : "Temporary duties",
        "Expired",
        "Permission deadline reached",
        Math.min(g.previewUntil ?? Infinity, g.expiresAt),
      );
      changed = true;
      return false;
    }
    if (!g.previewUntil && remind(g, now)) {
      decision(
        book,
        "System",
        g.id,
        "Administrative review",
        "Due",
        now < g.reviewAt!
          ? "Upcoming permission review"
          : "Scheduled permission review",
        now,
      );
      changed = true;
    }
    return true;
  });
  return changed;
}
export function authority(
  book: Register,
  actor: { id: string; role?: string },
  scope: Scope,
  now: number,
  id?: unknown,
) {
  if (actor.role === "admin")
    return id === undefined || id === "admin" ? "admin" : undefined;
  if (actor.role !== "instructor") return;
  return book.grants.find(
    (g) =>
      (id === undefined || g.id === id) &&
      g.staffId === actor.id &&
      !g.previewUntil &&
      g.scopes.includes(scope) &&
      activeAt(g, now),
  )?.id;
}
export function reviewCoverage(
  book: Register,
  g: Grant,
  by: string,
  input: Record<string, unknown>,
  now: number,
) {
  if (g.previewUntil || g.expiresAt <= now)
    reject("Coverage is unavailable.", 403);
  if (
    (g.reviewAt ?? null) !== input.expectedReview ||
    g.reviewVersion !== input.reviewVersion
  )
    reject("Reload before reviewing this assignment.", 409);
  const { reason, decision: choice } = input;
  if (typeof reason !== "string" || !reviewReasons.some((r) => r === reason))
    reject("Choose a review reason.");
  if (choice === "revoke") {
    book.grants = book.grants.filter((item) => item.id !== g.id);
    decision(book, by, g.id, "Administrative review", "Revoked", reason, now);
    return;
  }
  if (!activeAt(g, now)) reject("Coverage is not active.", 403);
  if (choice !== "retain" && choice !== "modify")
    reject("Choose a review decision.");
  const dates = windowFor(
    {
      expiresAt: choice === "modify" ? input.expiresAt : undefined,
      reviewAt: input.reviewAt,
    },
    now,
    g.expiresAt,
  );
  if (dates.reviewAt !== undefined && dates.reviewAt === g.reviewAt)
    reject("Choose a new review date.");
  if (choice === "modify") {
    const scopes = scopesFor(input.scopes, g.scopes);
    if (scopes.length === g.scopes.length && dates.expiresAt === g.expiresAt)
      reject("Reduce duties or shorten the assignment.");
    g.scopes = scopes;
    g.expiresAt = dates.expiresAt!;
  }
  g.reviewAt = dates.reviewAt;
  g.reviewVersion = crypto.randomUUID();
  delete g.remindedAt;
  decision(
    book,
    by,
    g.id,
    "Administrative review · " + g.scopes.join(", "),
    choice === "retain" ? "Retained" : "Modified",
    reason,
    now,
  );
}
