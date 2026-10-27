import { createHash } from "node:crypto";
/** Deterministic revision of the exact workspace JSON; never exposed as a security token. */
export function workspaceRevision(data: unknown): string {
  const serialized = JSON.stringify(data);
  if (!serialized) throw TypeError("Workspace must be JSON serializable.");
  return createHash("sha256").update(serialized).digest("hex");
}
