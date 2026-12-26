import "server-only";
import { project } from "./academic-calculation";
import { personalChanges } from "./academic-records";
import { emptyData, type Data } from "../core";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { accountWorkspaceRevision, workspaceRevisionStatus } from "../domain/workspace-revisions";
import { ApplicationError } from "./errors";
import { archiveDailyWorkspace } from "./workspace-backups";
import { examHistory } from "./exam-history";
import { examCompletions } from "./exam-completions";
import { mergeExamHistory } from "../domain/exam-history";
import { pruneMockExamHistory } from "../domain/mock-exams";
import { logServiceWarning } from "./service-monitoring";

const key = (id:string) => `workspace:${id}`;
async function archiveIfAvailable(userId:string, workspace:Data) {
  try {
    await archiveDailyWorkspace(userId,workspace);
  } catch {
    // A failed optional snapshot must never report a successful primary
    // workspace save as failed; Settings exposes actual archived dates.
    logServiceWarning("workspace-backup-write-failed");
  }
}
export async function getWorkspace(userId: string): Promise<Data> {
  await examCompletions.recover(userId);
  const data = (await kvGet<Data>(key(userId))) ?? emptyData();
  await examHistory.archiveWorkspace(userId, data.mockExams ?? []);
  const archived = await examHistory.all(userId);
  return project(archived.length ? { ...data, mockExams: mergeExamHistory(archived, data.mockExams ?? []) } : data, await personalChanges(userId));
}
export async function getWorkspaceVersioned(userId: string) {
  await examCompletions.recover(userId);
  // Authentication and cloud revisions use the bounded stored workspace.
  // Learning services use getWorkspace; the browser loads history separately.
  const data = (await kvGet<Data>(key(userId))) ?? emptyData();
  await examHistory.archiveWorkspace(userId, data.mockExams ?? []);
  return {data:project(data,await personalChanges(userId)), revision:accountWorkspaceRevision(userId, data)};
}
export function assertWorkspaceRevisionAccount(userId: string, revision: unknown): asserts revision is string {
  switch (workspaceRevisionStatus(userId, revision)) {
    case "valid":
      return;
    case "legacy":
      throw new ApplicationError("This SAT Studio tab is outdated. Export unsaved work, then reload before saving.", 428);
    case "different-account":
      throw new ApplicationError("The signed-in account changed. Export unsaved work, then reopen the workspace for the correct account.", 409);
    case "invalid":
      throw new ApplicationError("Invalid workspace revision.", 400);
  }
}
/** Public cloud writes always require a revision to prevent a stale device
 * from overwriting newer progress. Authenticated callers may not bypass CAS
 * through the old unversioned compatibility path.
 */
export async function saveWorkspaceVersioned(
  userId: string, workspace: Data, expectedRevision: string,
  authorizeChange?: (current: Data, next: Data) => Promise<void>,
) {
  assertWorkspaceRevisionAccount(userId, expectedRevision);
  const prior = await kvGet<Data>(key(userId));
  const current = prior ?? emptyData();
  workspace = project(workspace,await personalChanges(userId),true);
  const persisted = workspace.mockExams
    ? { ...workspace, mockExams: pruneMockExamHistory(workspace.mockExams) }
    : workspace;
  const currentRevision = accountWorkspaceRevision(userId, current);
  const nextRevision = accountWorkspaceRevision(userId, persisted);
  if (currentRevision !== expectedRevision && currentRevision !== nextRevision)
    throw new ApplicationError(
      "Your workspace changed on another device. Download any unsaved data, then refresh before editing to avoid replacing newer work.",
      409,
    );
  if (currentRevision !== nextRevision) await authorizeChange?.(current, persisted);
  // Preserve both sides before a restore, import, or recent-cache reduction.
  // A failed archive prevents the primary write; retry safely repairs indexes.
  const candidates = mergeExamHistory(current.mockExams ?? [], workspace.mockExams ?? []);
  await examHistory.archiveWorkspace(userId, candidates);
  // Retries of an already-applied snapshot are idempotent: this can happen when
  // the network response is lost after a successful conditional write.
  if (currentRevision === nextRevision) {
    await archiveIfAvailable(userId,persisted);
    return currentRevision;
  }
  const saved = prior
    ? await kvCompareAndSet(key(userId),prior,persisted)
    : await kvSetNX(key(userId),persisted);
  if (!saved)
    throw new ApplicationError(
      "Your workspace was updated elsewhere during saving. Refresh before editing again.",
      409,
    );
  await archiveIfAvailable(userId,persisted);
  return accountWorkspaceRevision(userId, persisted);
}
