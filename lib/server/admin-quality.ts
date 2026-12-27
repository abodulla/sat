import "server-only";
import { kvGet, kvSetNX, kvCompareAndSet, rateLimited } from "./storage";
import {
  emptyQuality,
  updateQuality,
  publicQuality,
  type Quality,
  type Outcomes,
} from "../domain/admin-quality";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { loggedInAccount } from "./auth/sessions";
import { reject } from "./errors";
import type { Cases } from "../domain/cases";

const key = "admin-quality:v1";
export const readQuality = () => kvGet<Quality>(key);
export async function qualityDesk(
  actor: string,
  input?: Record<string, unknown>,
) {
  async function verify() {
    const current = await loggedInAccount();
    if (current?.id !== actor || current.role !== "admin")
      reject("Administrator access changed.", 403);
  }
  if (input && (await rateLimited("quality:" + actor, 60, 600)))
    reject("Wait before trying again.", 429);
  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  const state = input
    ? await retryAtomicUpdate<Quality, Quality>(
        readQuality,
        (old) => {
          const next = updateQuality(old ?? emptyQuality(), actor, input, now);
          return { next, result: next };
        },
        async (old, next) => {
          await verify();
          return old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next);
        },
      )
    : await readQuality();
  const [cases, outcomes] = await Promise.all([
    kvGet<Cases>("beta-cases:v1"),
    kvGet<Outcomes>("ai-outcomes:v1:" + day),
  ]);
  await verify();
  return {
    ...publicQuality(state ?? emptyQuality(), actor),
    day,
    outcomes: outcomes ?? {},
    flags: (cases ?? []).flatMap((c) =>
      c.aiFlag ? [{ id: c.id, reason: c.aiFlag, status: c.status }] : [],
    ),
  };
}
export type Desk = Awaited<ReturnType<typeof qualityDesk>>;
