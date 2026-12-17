/** A temporary, account-scoped browser recovery copy for unconfirmed cloud edits. */
import { parseImport } from "../domain/backups.ts";
import type { Data } from "../domain/types.ts";

const PREFIX = "sat-studio-cloud-recovery-v1:";
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export function recoveryKey(accountId: string): string {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(accountId))
    throw new Error("Invalid account identifier.");
  return PREFIX + accountId;
}

export function recoveryPayload(data: Data, updatedAt = new Date().toISOString(), revision?:string|null): string {
  return JSON.stringify({updatedAt, data, revision});
}

export function readRecoveryPayload(
  raw: string | null,
  now = Date.now(),
): Data | null {
  if (!raw || raw.length > 2 * 1024 * 1024) return null;
  try {
    const input: unknown = JSON.parse(raw);
    if (!input || typeof input !== "object") return null;
    const item = input as Record<string, unknown>;
    if (typeof item.updatedAt !== "string") return null;
    const at = Date.parse(item.updatedAt);
    if (!Number.isFinite(at) || at > now + 5 * 60 * 1000 || at < now - MAX_AGE)
      return null;
    return parseImport(item.data);
  } catch {
    return null;
  }
}
