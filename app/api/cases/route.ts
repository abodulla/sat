import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount, kvGet, kvSetNX, rateLimited } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { ApplicationError } from "@/lib/server/errors";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import {prioritizeCases} from "@/lib/server/administrative-duties";
import { visibleCases, updateCases, type Cases } from "@/lib/domain/cases";
const key = "beta-cases:v1";
async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    const read = () => kvGet<Cases>(key);
    const input = req.method === "POST" ? await body(req, 6000) : null;
    if (input && (await rateLimited("cases:" + actor.id, 30, 600)))
      return fail("Too many updates. Try later.", 429);
    const all = input
      ? await retryAtomicUpdate<Cases, Cases>(
          read,
          (old) => {
            const next = updateCases(
              old ?? [],
              actor,
              input,
              new Date().toISOString(),
            );
            return { next, result: next };
          },
          (old, next) =>
            old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
        )
      : ((await read()) ?? []);
    const queue=actor.role==="admin"?await prioritizeCases(all):all;
    const current = await loggedInAccount();
    if (current?.id !== actor.id || current.role !== actor.role)
      return fail("Account changed.", 403);
    return json({ cases: visibleCases(queue, current) });
  } catch (e) {
    return e instanceof ApplicationError
      ? fail(e.message, e.status)
      : fail("Case service unavailable.", 503);
  }
}
export { handle as GET, handle as POST };
