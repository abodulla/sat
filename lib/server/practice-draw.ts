import "server-only";
import { kvGet, kvSetNX } from "./storage";

export async function matchesDraw(
  userId: string,
  id: unknown,
  ids: string[],
  issue = false,
  kind: "mastery" | "offline" = "mastery",
) {
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) return false;
  const key = kind + "-draw:" + userId + ":" + id;
  if (issue && (await kvSetNX(key, ids, 90 * 86400))) return true;
  const existing = await kvGet<string[]>(key);
  if (
    !existing ||
    existing.length !== ids.length ||
    !ids.every((value, i) => value === existing[i])
  )
    return false;
  // A competing classroom draw can win between reserving a session and its items.
  if (kind === "mastery")
    for (const item of ids.filter((q) => q.startsWith("mastery-"))) {
      const claim = await kvGet<string>(exposureKey(userId, item));
      if (claim && claim !== "personal:" + id) return false;
    }
  return true;
}

// Both recovery surfaces draw from the same small private reserve. A claim
// survives an abandoned session, a failed save, or a workspace restoration.
const exposureKey = (learner: string, item: string) =>
  "recovery-exposure:v1:" + learner + ":" + item;
export async function availableRecovery<T extends { id: string }>(
  learner: string,
  pool: T[],
  token: string,
) {
  const prior = await Promise.all(
    pool.map((q) => kvGet<string>(exposureKey(learner, q.id))),
  );
  return pool.filter((_, i) => !prior[i] || prior[i] === token);
}
export async function claimRecovery(
  learner: string,
  id: string,
  token: string,
) {
  const key = exposureKey(learner, id);
  return (await kvSetNX(key, token)) || (await kvGet(key)) === token;
}
