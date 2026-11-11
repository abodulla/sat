import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { hashToken } from "@/lib/server/auth/credentials";
import { kvGet,kvSetNX,kvCompareAndSet,rateLimited } from "@/lib/server/storage";
import { body,fail,json,sameOrigin } from "@/lib/http";
import {
  EXTRA_SECTIONS,publicExtraQuestions,gradeExtraPractice,
  validateExtraExam,type ExtraAttempt,
} from "@/lib/domain/extra-exam-practice";
import {
  type SavedExtraAttempt,summarizeExtraAttempt,validExtraAttemptId,
} from "@/lib/domain/extra-exam-history";
import { extraExamProgressSnapshot } from "@/lib/domain/extra-exam-insights";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const historyKey=(userId:string)=>"extra-exam-attempts:"+userId;
const readHistory=async(userId:string)=>
  (await kvGet<SavedExtraAttempt[]>(historyKey(userId)))??[];
async function saveHistory(userId:string,result:SavedExtraAttempt) {
  const key=historyKey(userId);
  for(let attempt=0;attempt<7;attempt++){
    const previous=await kvGet<SavedExtraAttempt[]>(key);
    const updated=[result,...(previous??[])].slice(0,40);
    const success=previous
      ?await kvCompareAndSet(key,previous,updated)
      :await kvSetNX(key,updated);
    if(success)return;
  }
  throw Error("Your practice history changed. Please try again.");
}
/** Questions and answer keys are separated until after the learner submits. */
export async function GET(req:NextRequest) {
  try {
    const user=await loggedInAccount();
    if(!user)return fail("Sign in to practice EST I or ACT and save results.",401);
    if(user.role==="admin")return fail("Student or instructor workspace required.",403);
    const attemptId=req.nextUrl.searchParams.get("attemptId");
    if(attemptId!==null){
      if(!validExtraAttemptId(attemptId))
        return fail("Invalid completed practice ID.",400);
      const history=await readHistory(user.id);
      const saved=history.find(item=>item.id===attemptId);
      if(!saved)return fail("Saved practice is unavailable.",404);
      if(!Array.isArray(saved.review))
        return fail("Detailed review was not stored for this older attempt.",409);
      return json({attempt:summarizeExtraAttempt(saved),review:saved.review});
    }
    const exam=req.nextUrl.searchParams.get("exam");
    const section=req.nextUrl.searchParams.get("section");
    const selected=validateExtraExam(exam,section);
    const history=await readHistory(user.id);
    return json({
      ...selected,
      questions:publicExtraQuestions(selected.exam,selected.section),
      availableSections:EXTRA_SECTIONS[selected.exam],
      recentAttempts:history.filter(item=>item.exam===selected.exam).slice(0,10).map(summarizeExtraAttempt),
      progress:extraExamProgressSnapshot(history).exams.find(item=>item.exam===selected.exam),
      note:"Original formative mini-drills; not official exam questions or scaled scores.",
    });
  }catch(error){
    if(error instanceof Error && /^(Choose EST|Choose an available)/.test(error.message))
      return fail(error.message,400);
    return fail("Unable to load exam practice.",503);
  }
}
export async function POST(req:NextRequest) {
  if(!sameOrigin(req))return fail("Request verification failed.",403);
  try{
    const user=await loggedInAccount();
    if(!user)return fail("Sign in before submitting practice.",401);
    if(user.role==="admin")return fail("Student or instructor workspace required.",403);
    const limited=await rateLimited("extra-exam-drill:"+hashToken(user.id),50,3600);
    if(limited)return fail("Too many submissions. Review your completed practice.",429);
    const input=await body(req,6000);
    const selected=validateExtraExam(input.exam,input.section);
    const seconds=input.seconds;
    if(!Number.isInteger(seconds) || (seconds as number)<0 || (seconds as number)>7200)
      return fail("Invalid practice duration.",400);
    let grading:ReturnType<typeof gradeExtraPractice>;
    try{grading=gradeExtraPractice(selected.exam,selected.section,input.answers);}
    catch(error){return fail(error instanceof Error?error.message:"Invalid answers.",400);}
    const record:ExtraAttempt={
      id:randomUUID(),exam:selected.exam,section:selected.section,
      date:new Date().toISOString(),correct:grading.correct,
      total:grading.total,seconds:seconds as number,
    };
    await saveHistory(user.id,{...record,review:grading.review});
    const progress=extraExamProgressSnapshot(await readHistory(user.id))
      .exams.find(item=>item.exam===selected.exam);
    return json({attempt:{...record,reviewAvailable:true},review:grading.review,progress,
      note:"Recorded accuracy is educational only, not an official EST or ACT score."},201);
  }catch(error){
    if(error instanceof Error && /^(Choose EST|Choose an available|Request too large)/.test(error.message))
      return fail(error.message,400);
    return fail("Practice could not be saved. No result has been confirmed.",503);
  }
}