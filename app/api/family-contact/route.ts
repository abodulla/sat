import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import type { Classroom } from "@/lib/academy";
import { loggedInAccount, type Account } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { retryAtomicUpdate } from "@/lib/domain/atomic-update";
import { validateDirectMessage } from "@/lib/domain/classroom-messages";
import { meetingConsent } from "@/lib/server/consent-links";
import { resolvedAccountRole } from "@/lib/server/auth/accounts";
import { ApplicationError } from "@/lib/server/errors";
import {
  kvGet,
  kvCompareAndSet,
  kvSetNX,
  rateLimited,
} from "@/lib/server/storage";

export const dynamic = "force-dynamic";
type Participant = { guardian: string; learner: string };
type Message = {
  id: string;
  text: string;
  from: "guardian" | "instructor";
  at: string;
};
type Thread = Participant & { ref: string; messages: Message[] };
const denied = () =>
  new ApplicationError("Contact access changed. Reopen the classroom.", 403);

// Keep guardian conversations completely separate from learner direct messages.
// A new enrollment or grant is a different audience, even for the same people.
async function audience(room: Classroom, pair: Participant) {
  const member = room.members.find((m) => m.id === pair.learner);
  if (!member) return null;
  const parent = await kvGet<Account>("user:" + pair.guardian);
  if (!parent || parent.suspended) return null;
  const grant = await meetingConsent(pair.guardian, pair.learner);
  if (!grant) return null;
  const ref = createHash("sha256")
    .update(
      JSON.stringify([
        room.id,
        room.teacherId,
        pair.learner,
        member.joinedAt,
        pair.guardian,
        grant,
      ]),
    )
    .digest("hex");
  return {
    ref,
    learner: member.name,
    guardian: parent.name,
    teacher: room.teacherName,
    classroom: room.name,
  };
}

async function handle(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Account changed.", 409);
    const roomId = req.nextUrl.searchParams.get("room");
    const learner = req.nextUrl.searchParams.get("learner");
    if (!roomId || !/^[a-f0-9-]{36}$/i.test(roomId)) throw denied();
    const parent = actor.role === "parent";
    if (parent ? !learner : actor.role !== "instructor" || learner !== null)
      throw denied();
    const pair = parent ? { guardian: actor.id, learner: learner! } : null;
    const room = async () => {
      const [value, current] = await Promise.all([
        kvGet<Classroom>("academy-room:" + roomId),
        loggedInAccount(),
      ]);
      if (!value || current?.id !== actor.id || current.role !== actor.role)
        throw denied();
      if (!parent && value.teacherId !== actor.id) throw denied();
      const teacher = await kvGet<Account>("user:" + value.teacherId);
      if (
        !teacher ||
        teacher.suspended ||
        (await resolvedAccountRole(teacher)) !== "instructor"
      )
        throw denied();
      return value;
    };
    const initial = await room();
    const key = "family-contact:v1:" + roomId + ":" + initial.teacherId;
    const read = () => kvGet<Thread[]>(key);
    const check = async () => {
      const value = await room();
      if (value.teacherId !== initial.teacherId) throw denied();
      return value;
    };
    let sentRef: string | undefined;
    if (req.method === "POST") {
      const input = await body(req, 12000).catch(() => null);
      if (
        !input ||
        input.confirmed !== true ||
        typeof input.ref !== "string" ||
        typeof input.id !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(input.id)
      )
        return fail("Preview and confirm this message first.");
      let text: string;
      try {
        text = validateDirectMessage(input.text);
      } catch {
        return fail("Enter a message of 1–2,000 characters.");
      }
      if (await rateLimited("family-contact:" + actor.id, 20, 60))
        return fail("Please wait before sending more messages.", 429);
      const message: Message = {
        id: input.id,
        text,
        at: new Date().toISOString(),
        from: parent ? "guardian" : "instructor",
      };
      sentRef = input.ref;
      await retryAtomicUpdate<Thread[], void>(
        read,
        async (old) => {
          const threads = old ?? [];
          const thread = threads.find((t) => t.ref === input.ref);
          const recipient = pair ?? thread;
          if (!recipient) throw denied();
          const access = await audience(await check(), recipient);
          if (!access || access.ref !== input.ref) throw denied();
          const existing = thread?.messages.find((m) => m.id === message.id);
          if (existing) {
            if (
              existing.from !== message.from ||
              existing.text !== message.text
            )
              throw new ApplicationError(
                "Message changed. Review it again.",
                409,
              );
            return { result: undefined };
          }
          if (
            (!thread && threads.length >= 500) ||
            (thread && thread.messages.length >= 200)
          )
            throw new ApplicationError(
              "Conversation storage is full. Please contact support.",
              409,
            );
          if (thread) thread.messages.push(message);
          else
            threads.push({
              guardian: recipient.guardian,
              learner: recipient.learner,
              ref: access.ref,
              messages: [message],
            });
          return { next: threads, result: undefined };
        },
        (old, next) =>
          old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next),
      );
    }
    const threads = (await read()) ?? [];
    const current = await check();
    if (pair) {
      const access = await audience(current, pair);
      if (!access || (sentRef && access.ref !== sentRef)) throw denied();
      return json({
        conversations: [
          {
            ...access,
            messages: threads.find((t) => t.ref === access.ref)?.messages ?? [],
          },
        ],
      });
    }
    const conversations = await Promise.all(
      threads.map(async (thread) => {
        const access = await audience(current, thread);
        return access?.ref === thread.ref
          ? { ...access, messages: thread.messages }
          : null;
      }),
    );
    // An earlier thread's grant or enrollment can change while reading a
    // different guardian. Validate the visible audience against a fresh room.
    const latest = await check();
    const verified = await Promise.all(
      conversations.map(async (conversation, index) => {
        if (!conversation) return null;
        const access = await audience(latest, threads[index]);
        return access?.ref === conversation.ref ? conversation : null;
      }),
    );
    if (sentRef && !verified.some((c) => c?.ref === sentRef)) throw denied();
    return json({ conversations: verified.filter(Boolean) });
  } catch (error) {
    return error instanceof ApplicationError
      ? fail(error.message, error.status)
      : fail("Contact service unavailable. Try again.", 503);
  }
}
export { handle as GET, handle as POST };
