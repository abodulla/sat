import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body,fail,json,sameOrigin } from "@/lib/http";
import { ApplicationError } from "@/lib/server/errors";
import { rateLimited } from "@/lib/server/storage";
import { hashToken } from "@/lib/server/auth/credentials";
import {
  ensureTrackExam,getTrackReview,readTrack,saveTrackAnswer,
  startTrack,submitTrackSection,
} from "@/lib/server/exam-tracks";

export const runtime="nodejs";
export const dynamic="force-dynamic";
function responseError(error:unknown){
  return fail(error instanceof Error?error.message:"Exam is temporarily unavailable.",
    error instanceof ApplicationError?error.status:503);
}
export async function GET(req:NextRequest) {
  try{
    const account=await loggedInAccount();
    if(!account)return fail("Sign in to use saved exam workflows.",401);
    if(account.role==="admin")return fail("Student or instructor account required.",403);
    const exam=ensureTrackExam(req.nextUrl.searchParams.get("exam"));
    const attemptId=req.nextUrl.searchParams.get("attemptId");
    if(attemptId!==null)
      return json({result:await getTrackReview(account.id,exam,attemptId)});
    return json(await readTrack(account.id,exam));
  }catch(error){return responseError(error);}
}
export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try {
    const account=await loggedInAccount();
    if(!account)return fail("Sign in to start or save an exam.",401);
    if(account.role==="admin")return fail("Student or instructor account required.",403);
    const input=await body(req,8000);
    const exam=ensureTrackExam(input.exam);
    if(input.action==="start"){
      const limit=await rateLimited("exam-track-start:"+hashToken(account.id),30,3600);
      if(limit)return fail("Too many exam starts. Continue your saved attempt.",429);
      if(input.includeScience!==undefined&&typeof input.includeScience!=="boolean")
        return fail("Invalid science choice.",400);
      return json({active:await startTrack(account.id,exam,input.includeScience===true)});
    }
    if(input.action==="save"){
      const saved=await saveTrackAnswer(account.id,exam,input.sessionId,
        input.sectionIndex,input.questionId,input.answer);
      return json({saved});
    }
    if(input.action==="submit")
      return json(await submitTrackSection(account.id,exam,
        input.sessionId,input.sectionIndex));
    return fail("Unknown exam action.",400);
  }catch(error){
    if(error instanceof Error && /^(Time expired|Choose a valid|Choose a question|This exam section)/.test(error.message))
      return fail(error.message,409);
    return responseError(error);
  }
}
