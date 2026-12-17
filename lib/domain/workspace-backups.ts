import type { Data } from "./types.ts";

/**
 * A bounded daily archive is a recovery aid, not a replacement for
 * administrator-managed off-site database backups.
 */
export const WORKSPACE_BACKUP_DAYS = 14;
export const WORKSPACE_BACKUP_TTL_SECONDS = 15 * 24 * 60 * 60;
const DAY_MS = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function eligibleWorkspaceBackupDates(
  now: Date = new Date(),
  count = WORKSPACE_BACKUP_DAYS,
): string[] {
  if (!Number.isInteger(count) || count < 1 || count > 31)
    throw new RangeError("Invalid backup date limit.");
  const midnight = Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z");
  return Array.from({ length: count }, (_, offset) =>
    new Date(midnight - offset * DAY_MS).toISOString().slice(0, 10));
}

export function validWorkspaceBackupDate(
  value: unknown,
  now: Date = new Date(),
): value is string {
  return typeof value === "string" && DATE_RE.test(value) &&
    eligibleWorkspaceBackupDates(now).includes(value);
}

/** Never preserve a usable in-progress exam access token in long-term backup. */
export function safeWorkspaceBackupData(workspace: Data): Data {
  const { activeExam: _activeExam, ...persisted } = workspace;
  return structuredClone(persisted);
}

/**
 * Historical progress may be replaced explicitly, but a still-active exam
 * capability belongs to the current session. Preserve it when importing an
 * older backup so restoring scores cannot strand an unfinished SAT module.
 */
export function mergeRestoredWorkspaceKeepingActiveExam(
  imported: Data,
  current: Data | null,
): Data {
  // Keep completed attempts added since the snapshot. Preferences and editable
  // plan fields still follow the version explicitly chosen by the learner.
  const practices = [...(current?.practices ?? [])];
  const completed = new Set(practices.map(p => p.id));
  for (const record of imported.practices) {
    if (completed.has(record.id)) continue;
    completed.add(record.id);
    practices.push(record);
  }
  const {activePractice, activeExam: _archivedExam, ...history}=imported;
  const draft=current?.activePractice ?? activePractice;
  return { ...history, practices,
    ...(current?.activeExam ? { activeExam: current.activeExam } : {}),
    ...(draft && !completed.has(draft.id) ? {activePractice:draft} : {}),
  };
}
