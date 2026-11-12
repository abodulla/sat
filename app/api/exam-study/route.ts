import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body,fail,json,sameOrigin } from "@/lib/http";
import { ensureTrackExam } from "@/lib/server/exam-tracks";
import { kvCompareAndSet,kvGet,kvSetNX,rateLimited } from "@/lib/server/storage";
import { hashToken } from "@/lib/server/auth/credentials";
import { retryAtomicUpdate,AtomicConflictError } from "@/lib/domain/atomic-update";
import { initialExamStudy,updateExamStudy,type ExamStudySettings } from "@/lib/domain/exam-study";
import type { ExtraExam } from "@/lib/domain/extra-exam-practice";
import { ApplicationError } from "@/lib/server/errors";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const studyKey=(userId:string,exam:ExtraExam)=>"exam-study:"+userId+":"+exam;
function handleError(error:unknown) {
  if(error instanceof ApplicationError)return fail(error.message,error.status);
  if(error instanceof AtomicConflictError)return fail("Study plan changed elsewhere. Try again.",409);
  return fail(error instanceof Error && /^(Choose a weekly|Choose a section|Choose a lesson|Cannot edit|Unknown study)/.test(error.message)
    ?error.message:"Study-plan service unavailable.",error instanceof Error && /^(Choose a weekly|Choose a section|Choose a lesson|Cannot edit|Unknown study)/.test(error.message)?400:503);
}
export async function GET(req:NextRequest) {
  try {
    const account=await loggedInAccount();
    if(!account)return fail("Sign in to view your study plan.",401);
    if(account.role==="admin")return fail("Student or instructor account required.",403);
    const exam=ensureTrackExam(req.nextUrl.searchParams.get("exam"));
    return json({study:(await kvGet<ExamStudySettings>(studyKey(account.id,exam)))??initialExamStudy(exam)});
  }catch(error){return handleError(error);}
}
export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try {
    const account=await loggedInAccount();
    if(!account)return fail("Sign in to edit your study plan.",401);
    if(account.role==="admin")return fail("Student or instructor account required.",403);
    if(await rateLimited("exam-study:"+hashToken(account.id),100,3600))
      return fail("Too many study-plan changes. Try again later.",429);
    const input=await body(req,1500);
    const exam=ensureTrackExam(input.exam);
    const key=studyKey(account.id,exam);
    const updatedAt=new Date().toISOString();
    const study=await retryAtomicUpdate<ExamStudySettings,ExamStudySettings>(
      ()=>kvGet<ExamStudySettings>(key),
      previous=>{
        const next=updateExamStudy(previous??initialExamStudy(exam),exam,input.action,input,updatedAt);
        return {next,result:next};
      },
      (previous,next)=>previous===null?kvSetNX(key,next):kvCompareAndSet(key,previous,next),
    );
    return json({study});
  }catch(error){return handleError(error);}
}
