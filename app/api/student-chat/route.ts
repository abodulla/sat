import type { NextRequest } from "next/server";
import { resolvedAccountRole, type Account } from "@/lib/server/auth/accounts";
import { chatActivity,chatPreferences,defaultChatPreferences,type ChatPreferences } from "@/lib/domain/chat-preferences";
import { getWorkspace } from "@/lib/server/workspaces";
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
  retainChat,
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
    const closed = process.env.SAT_STUDENT_CHAT_ENABLED !== "1" || process.env.SAT_CHAT_MODERATION_CONFIRMED !== "1";
    if(actor.role==="student"&&(await getWorkspace(actor.id)).activeExam)
      return write?fail("Finish your exam before opening student chat.",403):json({disabled:true,paused:true,posts:[]});
    const roster = (process.env.SAT_CHAT_MODERATOR_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if ((!roster.length && !closed) || (closed && actor.role==="admin" && !roster.includes(actor.id)))
      return write
        ? fail("No moderation coverage.", 403)
        : json({ disabled: true, paused: true, posts: [] });
    if (actor.role === "admin" && !roster.includes(actor.id) && !write)
      return fail("Moderator assignment required.", 403);
    const read = () => kvGet<ChatState>(key);
    async function cleanup(state: ChatState) {
      retainChat(state, Date.now(), days);
      if (state.coverage) {
        const id = state.coverage.moderator;
        const user = roster.includes(id)
          ? await kvGet<Account>("user:" + id)
          : null;
        if (
          (state.paused && !state.coverage.privateReview) ||
          closed!==Boolean(state.coverage.privateReview) ||
          state.coverage.until <= Date.now() ||
          !user ||
          user.suspended ||
          user.deletedAt ||
          user.emailVerificationRequired ||
          (await resolvedAccountRole(user)) !== "admin"
        ) {
          state.paused = true;
          delete state.coverage;
        }
      }
      if(closed) state.paused=true;
      return state;
    }
    const days = Number(process.env.SAT_CHAT_RETENTION_DAYS ?? 30);
    const persist = async (previous: ChatState | null, next: ChatState) => {
      const current=await loggedInAccount();
      if(current?.id!==actor.id || current.role!==actor.role)
        throw new ApplicationError("Your account changed.",403);
      return previous ? kvCompareAndSet(key, previous, next) : kvSetNX(key, next);
    };
    const prefKey="chat-prefs:v1:"+actor.id;
    const prefs=()=>kvGet<ChatPreferences>(prefKey);
    const input=write?await body(req,4096):null;
    if(closed && actor.role==="student" && input && input.action!=="appeal")
      return fail("Student chat is disabled.",403);
    const preferenceChange=actor.role==="student" && (input?.action==="preferences"||input?.action==="read");
    if (input && !preferenceChange) {
      if (
        actor.role === "admin" &&
        !roster.includes(actor.id) &&
        input.action !== "pause"
      )
        return fail("Moderator assignment required.", 403);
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
      const id = randomUUID();
      await retryAtomicUpdate(
        read,
        async (current) => ({
          next: changeChat(
            await cleanup(current ?? emptyChat()),
            actor,
            input,
            id,
            new Date().toISOString(),
            closed,
          ),
          result: true,
        }),
        persist,
      );
    }
    if (actor.role === "admin" && !roster.includes(actor.id))
      return json({ disabled: true, paused: true, posts: [] });
    const view = await retryAtomicUpdate(
      read,
      async (current) => {
        const before = JSON.stringify(current);
        const state = await cleanup(current ?? emptyChat());
        return {
          result: chatView(state, actor),
          ...(!current || before === JSON.stringify(state)
            ? {}
            : { next: state }),
        };
      },
      persist,
    );
    const current=await loggedInAccount();
    if(current?.id!==actor.id || current.role!==actor.role) return fail("Your account changed.",403);
    if(actor.role==="admin")return json({...view,retentionDays:days,closed});
    if(closed) return json(view.cases.length ? {...view, closed,retentionDays:days} : {disabled:true,paused:true,posts:[]});
    const personal=preferenceChange&&input?await retryAtomicUpdate<ChatPreferences,ChatPreferences>(prefs,
      current=>{
        const next=chatPreferences(current??defaultChatPreferences,view.posts,input);
        return {next,result:next};
      },(old,next)=>old?kvCompareAndSet(prefKey,old,next):kvSetNX(prefKey,next))
      :await prefs()??defaultChatPreferences;
    return json({ ...view, activity:chatActivity(personal,view.posts,new Date().getUTCHours()), retentionDays:days });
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
