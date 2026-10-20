import "server-only";
import { emptyData, type Data } from "../core";
import { kvGet, kvSet } from "./storage";
export async function getWorkspace(userId: string): Promise<Data> {
  return (await kvGet<Data>(`workspace:${userId}`)) ?? emptyData();
}
export async function saveWorkspace(userId: string, workspace: Data) {
  await kvSet(`workspace:${userId}`, workspace);
}
