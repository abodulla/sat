import { createHash } from "node:crypto";
/** Deterministic fingerprint of exact JSON, also used by existing backup records. */
export function workspaceRevision(data: unknown): string {
  const serialized = JSON.stringify(data);
  if (!serialized) throw TypeError("Workspace must be JSON serializable.");
  return createHash("sha256").update(serialized).digest("hex");
}

function workspaceAccountScope(accountId: string): string {
  return workspaceRevision(["sat-studio-workspace", accountId]);
}

/** Two accounts with identical data must still have different write revisions. */
export function accountWorkspaceRevision(
  accountId: string,
  data: unknown,
): string {
  return `${workspaceAccountScope(accountId)}.${workspaceRevision(data)}`;
}

export function workspaceRevisionStatus(
  accountId: string,
  revision: unknown,
): "valid" | "legacy" | "invalid" | "different-account" {
  if (typeof revision !== "string") return "invalid";
  if (/^[a-f0-9]{64}$/.test(revision)) return "legacy";
  if (!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(revision)) return "invalid";
  return revision.startsWith(workspaceAccountScope(accountId) + ".")
    ? "valid"
    : "different-account";
}
