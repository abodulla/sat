import { observeGeneration, claimGeneration, confirmActor, checkStudyWindow } from "@/lib/server/ai-requests";
import { entitlementFailure, requireFeature } from "@/lib/server/entitlements/http";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { accountContextConflict, body, fail, json, sameOrigin } from "@/lib/http";
import {
  cloudEnabled, getWorkspace, hashToken, loggedInAccount,
} from "@/lib/cloud";
import {
  kvGet, kvSet, kvDel, kvCompareAndSet,
} from "@/lib/server/storage";
import { questions } from "@/lib/questions";
import {
  answerCoachQuestion, beginCoachSession, validateCoachCategory,
  COACH_QUESTION_COUNT, COACH_SESSION_SECONDS,
  type CoachSession,
} from "@/lib/domain/agent-lesson";
import { recentPracticeExclusions } from "@/lib/domain/agent-practice";
import { studyAgentProvider } from "@/lib/server/study-agent";
import { coachNarration } from "@/lib/server/agent-lesson";
import { saveUserCoachFollowup } from "@/lib/server/agent-followup";
import { ApplicationError } from "@/lib/server/errors";
import { authorizeStudyFeature } from "@/lib/server/student-entitlements";
import { canUseStudyAgent } from "@/lib/roles";
import { logServiceWarning } from "@/lib/server/service-monitoring";

export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;

const key=(userId:string,id:string)=>
  "study-coach:"+hashToken(userId)+":"+id;
const SESSION_ID=/^[a-f0-9-]{36}$/i;

export async function POST(req:NextRequest) {
  return observeGeneration("coach",generate(req));
}

async function generate(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  const user=await loggedInAccount();
  if(!user)return fail("Sign in to start a private AI teaching session.",401);
  if(!canUseStudyAgent(user.role))return fail("Student or instructor workspace required.",403);
  const conflict = accountContextConflict(req, user.id);
  if (conflict) return conflict;
  try {
    const input=await body(req,2000);
    const action=input.action;
    if(action!=="start"&&action!=="answer")
      return fail("Invalid teaching action.",400);
    await checkStudyWindow(user);
    const access = await authorizeStudyFeature(user, "coach",
      action === "answer" ? "ai.explanations" : "ai.tutoring");
    if (!cloudEnabled || !studyAgentProvider())
      return fail("Interactive AI teaching requires cloud storage and a connected AI model.", 503);

    // The existing hourly request guard covers replay attempts. Commercial
    // usage applies only to a successful model response and a winning write.
    await claimGeneration(user,"coach",input.requestId);
    await access.consume();
    if(action==="start") {
      const category=validateCoachCategory(input.category);
      const workspace=await getWorkspace(user.id);
      const prepared=beginCoachSession(randomUUID(),category,questions,
        recentPracticeExclusions(workspace,category));
      // Request the real model BEFORE any state changes so service failure
      // cannot create abandoned sessions that appear to have been taught.

      const opening=await coachNarration({kind:"opening",category});
      const current=await confirmActor(user);
    await access.confirm();
      await kvSet(key(user.id,prepared.session.id),prepared.session,
        COACH_SESSION_SECONDS);
      try { await requireFeature(current,"ai.tutoring",true); }
      catch(error) {
        await kvDel(key(user.id,prepared.session.id));
        throw error;
      }
      return json({
        sessionId:prepared.session.id,
        step:1,total:COACH_QUESTION_COUNT,
        question:prepared.question,
        opening,
        disclaimer:"A short independent SAT-style mini-lesson, not an official SAT score.",
      },201);
    }

    if(typeof input.sessionId!=="string"||!SESSION_ID.test(input.sessionId))
      return fail("Invalid teaching session.",400);
    if(typeof input.questionId!=="string"||
       !/^[A-Za-z0-9_-]{1,100}$/.test(input.questionId))
      return fail("Invalid question.",400);
    const saved=await kvGet<CoachSession>(key(user.id,input.sessionId));
    if(!saved)return fail("Teaching session not found or expired.",410);
    // Prevent replaying an answer for one question onto a different question.
    if(saved.id!==input.sessionId || saved.currentId!==input.questionId)
      return fail("This question has already been submitted or your lesson has moved on.",409);
    const result=answerCoachQuestion(saved,input.answerIndex,questions);
    const submittedQuestion=questions.find(q=>q.id===saved.currentId)!;
    const {
      correct:_correct, explanation:_explanation, ...safeQuestion
    }=submittedQuestion;

    const tutorMessage=await coachNarration({
      kind:"feedback",category:saved.category,
      question:safeQuestion,feedback:result.feedback,
    });
    const current=await confirmActor(user);
    await access.confirm();
    // Atomic claim means two tabs cannot mark the same lesson step twice.
    if(!await kvCompareAndSet(
      key(user.id,input.sessionId),saved,result.session,
      COACH_SESSION_SECONDS,
    ))return fail("Your lesson advanced in another tab. Start a new lesson to continue.",409);
    try {await requireFeature(current,"ai.explanations",true);}
    catch(error){
      // Never rewind a subsequent answer from another device.
      await kvCompareAndSet(key(user.id,input.sessionId),result.session,saved,COACH_SESSION_SECONDS);
      throw error;
    }
    // The coaching score remains separate from the learner's official
    // workspace. Only the last completed lesson gets a private checkpoint.
    let followupRecorded = false;
    if (result.completed) {
      try {
        await saveUserCoachFollowup(user.id,{
          category:saved.category,
          completedAt:new Date().toISOString(),
          lessonCorrect:result.correctCount,
          lessonTotal:COACH_QUESTION_COUNT,
          coachedQuestionIds:result.session.usedIds,
        });
        followupRecorded = true;
      } catch {
        // The answer has already been atomically graded: do not pretend a
        // failed checkpoint means the learner should submit the answer again.
      }
    }
    return json({
      feedback:result.feedback,
      tutorMessage,
      nextQuestion:result.nextQuestion,
      completed:result.completed,
      answered:result.session.attempts.length,
      total:COACH_QUESTION_COUNT,
      correctCount:result.correctCount,
      followupRecorded,
      note:"Coaching checks do not change SAT scores or verified mastery progress.",
    });
  }catch(e){
    const denied = entitlementFailure(e);
    if (denied) return denied;
    if (e instanceof ApplicationError) return fail(e.message, e.status);
    if(e instanceof Error &&
      /^(Choose an available|Invalid coaching|Invalid teaching|Not enough fresh|No original coaching|This coaching session|This question|Choose one of|No new original|Request too large)/.test(e.message))
      return fail(e.message,400);
    logServiceWarning("study-agent-request-failed");
    return fail(
      "The real AI lesson could not complete this request. Your grades and study history were not changed.",
      503,
    );
  }
}
