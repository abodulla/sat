import "server-only";
import { emptyData, type Data } from "../core";
import { kvGet, kvSet, kvSetNX, kvCompareAndSet } from "./storage";
import { workspaceRevision } from "../domain/workspace-revisions";
import { ApplicationError } from "./errors";

const key = (id:string) => `workspace:${id}`;
export async function getWorkspace(userId: string): Promise<Data> {
  return (await kvGet<Data>(key(userId))) ?? emptyData();
}
export async function getWorkspaceVersioned(userId: string) {
  const data = await getWorkspace(userId);
  return {data, revision:workspaceRevision(data)};
}
/** Compatibility entry point for existing older clients and test fixtures. */
export async function saveWorkspace(userId: string, workspace: Data) {
  await kvSet(key(userId), workspace);
}
/** Use conditional writes for modern clients. A conflict must be resolved explicitly
 * instead of silently overwriting progress saved by another device.
 */
export async function saveWorkspaceVersioned(
  userId: string, workspace: Data, expectedRevision?: string,
) {
  if (expectedRevision === undefined) {
    await saveWorkspace(userId, workspace);
    return workspaceRevision(workspace);
  }
  if (!/^[a-f0-9]{64}$/.test(expectedRevision))
    throw new ApplicationError("Invalid workspace revision.",400);
  const prior = await kvGet<Data>(key(userId));
  const current = prior ?? emptyData();
  // Retries of an already-applied snapshot are idempotent: this can happen when
  // the network response is lost after a successful conditional write.
  const currentRevision = workspaceRevision(current);
  if (currentRevision === workspaceRevision(workspace)) return currentRevision;
  if (currentRevision !== expectedRevision)
    throw new ApplicationError(
      "Your workspace changed on another device. Download any unsaved data, then refresh before editing to avoid replacing newer work.",
      409,
    );
  const saved = prior
    ? await kvCompareAndSet(key(userId),prior,workspace)
    : await kvSetNX(key(userId),workspace);
  if (!saved)
    throw new ApplicationError(
      "Your workspace was updated elsewhere during saving. Refresh before editing again.",
      409,
    );
  return workspaceRevision(workspace);
}
