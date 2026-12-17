import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import {
  kvGet,
  kvSetNX,
  kvCompareAndSet,
  rateLimited,
} from "@/lib/server/storage";
import { ApplicationError } from "@/lib/server/errors";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import {
  chatEligible,
  chatView,
  changeChat,
  emptyChat,
  type ChatState,
} from "@/lib/domain/student-chat";

const key = "student-chat:v1";
async function handle(req: NextRequest, write: boolean) {
  if (write && !sameOrigin(req))
    return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin" && !chatEligible(actor))
      return fail("Verified student access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    if (process.env.SAT_STUDENT_CHAT_ENABLED !== "1")
      return write
        ? fail("Student chat is disabled.", 403)
        : json({ disabled: true, paused: true, posts: [] });
    const read = () => kvGet<ChatState>(key);
    if (write) {
      const input = await body(req, 4096);
      if (
        actor.role !== "admin" &&
        (await rateLimited(
          "student-chat:" +
            actor.id +
            ":" +
            (input.action === "send" ? "post" : "safety"),
          12,
          60,
        ))
      )
        return fail("Try again in a minute.", 429);
      const id = randomUUID(),
        at = new Date().toISOString();
      await retryAtomicUpdate(
        read,
        (current) => ({
          next: changeChat(current ?? emptyChat(), actor, input, id, at),
          result: true,
        }),
        (previous, next) =>
          previous ? kvCompareAndSet(key, previous, next) : kvSetNX(key, next),
      );
    }
    return json(chatView((await read()) ?? emptyChat(), actor));
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Chat is temporarily unavailable.", 503);
  }
}
export function GET(req: NextRequest) {
  return handle(req, false);
}
export function POST(req: NextRequest) {
  return handle(req, true);
}
