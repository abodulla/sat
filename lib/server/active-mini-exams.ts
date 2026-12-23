import "server-only";
import { MiniExamHolds } from "./mini-exam-holds";
import { storage } from "./storage";

export const miniHolds = new MiniExamHolds(storage);

export async function withMiniHolds(
  owner: string,
  catalog: ReadonlySet<string>,
) {
  const holds = new Set(catalog);
  for (const id of await miniHolds.questions(owner))
    holds.add("question:" + id);
  return holds;
}
