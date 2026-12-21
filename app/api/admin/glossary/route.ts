import type { NextRequest } from "next/server";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { loggedInAccount, kvGet, kvSetNX, rateLimited } from "@/lib/cloud";
import { kvCompareAndSet } from "@/lib/server/storage";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { updateGlossary, type Term } from "@/lib/domain/reviewer-glossary";
import { ApplicationError } from "@/lib/server/errors";

const key = "reviewer-glossary:v1";
const read = () => kvGet<Term[]>(key);
const unavailable = () =>
  fail("The reviewer glossary is unavailable. Try again.", 503);

export async function GET(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    return json({ terms: (await read()) ?? [] });
  } catch {
    return unavailable();
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen the correct account.", 409);
    if (await rateLimited("glossary:" + actor.id, 60, 600))
      return fail("Try again later.", 429);
    const input = await body(req, 8000).catch(() => null);
    if (!input) return fail("Invalid glossary request.");
    const terms = await retryAtomicUpdate<Term[], Term[]>(
      read,
      (old) => {
        const next = updateGlossary(old ?? [], actor.id, input, Date.now());
        return { next, result: next };
      },
      (old, next) =>
        old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
    );
    return json({ terms });
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : unavailable();
  }
}
