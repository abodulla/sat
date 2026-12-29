import type { Data } from "./types.ts";
import { safeWorkspaceBackupData } from "./workspace-backups.ts";
import { workspaceRevision } from "./workspace-revisions.ts";

export const DAILY_BACKUP_VERSION = 1;
export type VerifiedDailyBackup = {
  version?: typeof DAILY_BACKUP_VERSION;
  date:string;
  savedAt:string;
  revision:string;
  data:Data;
};

/** Detect incomplete or corrupted saved snapshots before listing or exporting.
 * The SHA-256 revision is an integrity check, not a cryptographic signature
 * against someone with direct write access to private storage.
 */
export function verifyDailyWorkspaceBackup(
  stored:unknown,
  expectedDate:string,
):VerifiedDailyBackup|null {
  if (!stored || typeof stored!=="object" || Array.isArray(stored))
    return null;
  const value=stored as Record<string,unknown>;
  // The original daily format had no version field. Do not interpret a
  // future format as today's data, even if its payload checksum is valid.
  if (Object.hasOwn(value,"version") && value.version!==DAILY_BACKUP_VERSION)
    return null;
  if (value.date!==expectedDate ||
      typeof value.savedAt!=="string" ||
      !Number.isFinite(Date.parse(value.savedAt)) ||
      !value.savedAt.startsWith(expectedDate+"T") ||
      typeof value.revision!=="string" ||
      !/^[a-f0-9]{64}$/.test(value.revision))
    return null;
  if(!value.data || typeof value.data!=="object" || Array.isArray(value.data))
    return null;
  const data=value.data as Partial<Data>;
  if(!Array.isArray(data.tests)||!Array.isArray(data.practices)||
     !Array.isArray(data.tasks)||typeof data.name!=="string"||
     typeof data.target!=="number"||
     Object.hasOwn(data,"activeExam"))
    return null;
  try {
    const sanitized=safeWorkspaceBackupData(data as Data);
    if(workspaceRevision(sanitized)!==value.revision)return null;
    return {
      version:DAILY_BACKUP_VERSION,
      date:expectedDate,
      savedAt:value.savedAt,
      revision:value.revision,
      data:sanitized,
    };
  } catch {
    return null;
  }
}
