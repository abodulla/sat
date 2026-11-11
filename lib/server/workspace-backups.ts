import "server-only";
import type { Data } from "../domain/types.ts";
import {
  eligibleWorkspaceBackupDates,
  safeWorkspaceBackupData,
  validWorkspaceBackupDate,
  WORKSPACE_BACKUP_TTL_SECONDS,
} from "../domain/workspace-backups.ts";
import { workspaceRevision } from "../domain/workspace-revisions.ts";
import { kvGet, kvSetNX } from "./storage";

type Snapshot = {
  date: string;
  savedAt: string;
  revision: string;
  data: Data;
};
const backupKey = (userId: string, date: string) =>
  `workspace-daily-backup:${userId}:${date}`;

/** Store the first successfully saved version each UTC day.
 * The account namespace and private storage API prevent cross-user access.
 * Never alter a successful primary workspace save if optional archival fails.
 */
export async function archiveDailyWorkspace(
  userId: string,
  workspace: Data,
  now = new Date(),
): Promise<boolean> {
  const date = now.toISOString().slice(0, 10);
  const data = safeWorkspaceBackupData(workspace);
  return kvSetNX(backupKey(userId, date), {
    date,
    savedAt: now.toISOString(),
    revision: workspaceRevision(data),
    data,
  } satisfies Snapshot, WORKSPACE_BACKUP_TTL_SECONDS);
}

/** Absence of an archive is normal on days without a successful save. */
export async function listDailyWorkspaceBackups(
  userId: string,
  now = new Date(),
) {
  const dates = eligibleWorkspaceBackupDates(now);
  const records = await Promise.all(dates.map(date =>
    kvGet<Snapshot>(backupKey(userId, date))));
  return records.flatMap((entry, index) => entry &&
    entry.date === dates[index] && entry.data &&
    typeof entry.revision === "string"
      ? [{
        date: entry.date,
        savedAt: entry.savedAt,
        revision: entry.revision,
      }] : []);
}

/** Read one historical user-only snapshot, without exposing other accounts. */
export async function readDailyWorkspaceBackup(
  userId: string,
  requestedDate: unknown,
  now = new Date(),
) {
  if (!validWorkspaceBackupDate(requestedDate, now))
    throw new RangeError("Choose a recent cloud backup date.");
  const snapshot = await kvGet<Snapshot>(backupKey(userId, requestedDate));
  if (!snapshot || snapshot.date !== requestedDate || !snapshot.data)
    return null;
  // Do not trust a historical record to preserve current token handling.
  return { ...snapshot, data: safeWorkspaceBackupData(snapshot.data) };
}
