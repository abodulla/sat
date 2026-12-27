import { randomInt, randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { chatEligible } from "@/lib/domain/student-chat";
import { rounds, updatePool, type Pool } from "@/lib/domain/student-peers";
import { resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { ApplicationError } from "@/lib/server/errors";
import {
  moderatePrivate,
  privateRestrictions,
} from "@/lib/server/private-moderation";
import { kvGet, kvSetNX, kvCompareAndSet } from "@/lib/server/storage";
import { studentTool, studentWindow } from "@/lib/server/student-tools";

export async function POST(req: NextRequest) {
  return studentTool(req, "peers", async (actor, input) => {
    const { kind, action } = input;
    if (kind !== "partner" && kind !== "battle")
      throw new ApplicationError("Choose a match type.");
    const key = "private-pairs:v1:" + kind;
    const id = actor.id;
    const read = () => kvGet<Pool>(key);
    const now = Date.now();
    if (action === "report" || action === "block") {
      const pair = (await read())?.find(
        (p) =>
          p.id === input.matchId &&
          p.expires > now &&
          p.players.some((s) => s.id === id && !s.closed),
      );
      const peer = pair?.players.find((s) => s.id !== id);
      if (!pair || !peer) throw new ApplicationError("Match unavailable.", 403);
      await moderatePrivate(
        id,
        peer.id,
        kind,
        pair.id,
        action,
        typeof input.reason === "string" ? input.reason : undefined,
      );
    }
    const token = randomUUID(),
      questions = rounds(randomInt);
    return retryAtomicUpdate<Pool, unknown>(
      read,
      async (old) => {
        const restrictions = await privateRestrictions();
        if (restrictions.suspended.includes(id) && action !== "withdraw")
          throw new ApplicationError("Matching is unavailable.", 403);
        const eligible = async (other: string) => {
          if (
            restrictions.suspended.includes(other) ||
            restrictions.blocks.some((b) => b.includes(id) && b.includes(other))
          )
            return false;
          const user = await kvGet<Account>("user:" + other);
          if (
            !user ||
            user.deletedAt ||
            user.suspended ||
            !chatEligible(user) ||
            (await resolvedAccountRole(user)) !== "student"
          )
            return false;
          try {
            await studentWindow(user);
            return true;
          } catch (e) {
            if (e instanceof ApplicationError && e.status === 409) return false;
            throw e;
          }
        };
        const next = (old ?? []).filter((p) => p.expires > now);
        const result = await updatePool(
          next,
          id,
          kind,
          input,
          now,
          token,
          questions,
          eligible,
        );
        return action === "status" && next.length === (old?.length ?? 0)
          ? { result }
          : { result, next };
      },
      (old, next) =>
        old
          ? kvCompareAndSet(key, old, next, 86400)
          : kvSetNX(key, next, 86400),
    );
  });
}
