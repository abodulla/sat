import "server-only";
import {
  changeChat,
  emptyChat,
  retainChat,
  type ChatState,
} from "../domain/student-chat";
import { retryAtomicUpdate } from "../domain/atomic-update";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { ApplicationError } from "./errors";
import { hashToken } from "./auth/credentials";
import type { Account } from "./auth/accounts";

const key = "student-chat:v1";
export async function privateRestrictions() {
  return (await kvGet<ChatState>(key)) ?? emptyChat();
}

// Only callers that resolved the peer from an authorized private interaction
// can create a case. Never copy the private content into the public feed.
export async function moderatePrivate(
  actor: string,
  target: string,
  kind: string,
  reference: string,
  action: "block" | "report",
  reason = "unsafe content",
) {
  const user = await kvGet<Account>("user:" + actor);
  if (!user || user.suspended || user.deletedAt || actor === target)
    throw new ApplicationError("Student access required.", 403);
  const id = hashToken(JSON.stringify([kind, reference, actor, target]));
  const at = new Date().toISOString();
  await retryAtomicUpdate<ChatState, void>(
    () => kvGet(key),
    (previous) => {
      const state = retainChat(
        previous ?? emptyChat(),
        Date.now(),
        Number(process.env.SAT_CHAT_RETENTION_DAYS ?? 30),
      );
      const existing = state.posts.find((p) => p.id === id);
      if (action === "report" && existing) return { result: undefined };
      if (
        action === "block" &&
        state.blocks.some(([a, b]) => a === actor && b === target)
      )
        return { result: undefined };
      if (action === "report" && state.posts.length >= 500)
        throw new ApplicationError(
          "Moderation queue is full. Try again later.",
          503,
        );
      // The temporary visible record allows the shared policy to validate the
      // action. Only a reported/escalated case or a block is committed.
      const postId = action === "block" ? id + "-block" : id;
      state.posts.push({
        id: postId,
        author: target,
        privateReport: true,
        text: "Private " + kind + " interaction",
        at,
        status: "approved",
        reports: [],
      });
      const next = changeChat(state, user, { action, postId, reason }, id, at, false, postId);
      if (action === "block")
        next.posts = next.posts.filter((p) => p.id !== postId);
      return { next, result: undefined };
    },
    (old, next) => (old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next)),
  );
}
