import "server-only";
import { randomUUID } from "node:crypto";
import { kvGet,kvSetNX,kvCompareAndSet } from "./storage";
import { AtomicConflictError,retryAtomicUpdate } from "../domain/atomic-update";
import { ApplicationError } from "./errors";
import {
  EXAM_TRACK_BLUEPRINT,completedTrackResult,gradeTrackSection,
  publicTrackSession,timedTrackAnswer,trackSections,sectionQuestions,validTrackExam,
  type ExamTrackSession,type SavedTrackResult,
} from "../domain/exam-tracks";
import type { ExtraExam } from "../domain/extra-exam-practice";

const TTL_SECONDS=24*60*60;
const key=(id:string,exam:ExtraExam)=>`exam-track:active:${id}:${exam}`;
const historyKey=(id:string,exam:ExtraExam)=>`exam-track:history:${id}:${exam}`;
const validUUID=(s:unknown)=>typeof s==="string"&&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);

export async function trackHistory(userId:string,exam:ExtraExam) {
  return (await kvGet<SavedTrackResult[]>(historyKey(userId,exam)))??[];
}
async function archiveTrackResult(userId:string,session:ExamTrackSession) {
  const result=completedTrackResult(session);
  try {
    await retryAtomicUpdate<SavedTrackResult[],SavedTrackResult>(
      ()=>kvGet<SavedTrackResult[]>(historyKey(userId,session.exam)),
      current=>{
        const existing=current?.find(item=>item.summary.id===session.id);
        if(existing)return {result:existing};
        return {next:[result,...(current??[])].slice(0,30),result};
      },
      (previous,next)=>previous===null
        ?kvSetNX(historyKey(userId,session.exam),next)
        :kvCompareAndSet(historyKey(userId,session.exam),previous,next),
    );
  }catch(error){
    if(error instanceof AtomicConflictError)
      throw new ApplicationError("Exam history was updated elsewhere. Retry.",409);
    throw error;
  }
  return result;
}
export async function readTrack(userId:string,exam:ExtraExam) {
  const active=await kvGet<ExamTrackSession>(key(userId,exam));
  if(active?.completedAt)await archiveTrackResult(userId,active);
  const history=await trackHistory(userId,exam);
  return {
    exam,title:EXAM_TRACK_BLUEPRINT[exam].title,
    active:active&&!active.completedAt?publicTrackSession(active):null,
    history:history.slice(0,10).map(item=>item.summary),
  };
}
export async function startTrack(userId:string,exam:ExtraExam,includeScience=false) {
  const storageKey=key(userId,exam);
  const current=await kvGet<ExamTrackSession>(storageKey);
  if(current&&!current.completedAt)return publicTrackSession(current);
  if(current?.completedAt)await archiveTrackResult(userId,current);
  const created=new Date().toISOString();
  const draft:ExamTrackSession={
    id:randomUUID(),exam,createdAt:created,sectionIndex:0,
    sections:trackSections(exam,includeScience).map((section,index)=>({
      section:section.key,startedAt:index===0?created:"",answers:{},
      // Preserve this exact exam even when new questions are released.
      minutes:section.minutes,questions:[...sectionQuestions(exam,section.key)],
    })),
  };
  if(!current){
    if(await kvSetNX(storageKey,draft,TTL_SECONDS))
      return publicTrackSession(draft);
  } else if(await kvCompareAndSet(storageKey,current,draft,TTL_SECONDS))
    return publicTrackSession(draft);
  const winner=await kvGet<ExamTrackSession>(storageKey);
  if(!winner)throw new ApplicationError("Could not start your exam. Retry.",409);
  if(winner.completedAt)throw new ApplicationError("Exam state changed. Retry start.",409);
  return publicTrackSession(winner);
}

export async function saveTrackAnswer(
  userId:string,exam:ExtraExam,sessionId:unknown,
  sectionIndex:unknown,questionId:unknown,answer:unknown,
) {
  if(!validUUID(sessionId))throw new ApplicationError("Invalid exam session.",400);
  try {
    return await retryAtomicUpdate<ExamTrackSession,{questionId:string;answer:number}>(
      ()=>kvGet<ExamTrackSession>(key(userId,exam)),
      current=>{
        if(!current||current.id!==sessionId||current.exam!==exam)
          throw new ApplicationError("This exam session is unavailable.",404);
        const saved=timedTrackAnswer(current,sectionIndex,questionId,answer);
        const next:ExamTrackSession={
          ...current,sections:current.sections.map((section,index)=>
            index===current.sectionIndex?{
              ...section,answers:{...section.answers,[saved.questionId]:saved.answer},
            }:section),
        };
        return {next,result:saved};
      },
      (previous,next)=>kvCompareAndSet(key(userId,exam),previous,next,TTL_SECONDS),
    );
  }catch(error){
    if(error instanceof AtomicConflictError)
      throw new ApplicationError("Answer changed on another device. Retry.",409);
    throw error;
  }
}

export async function submitTrackSection(
  userId:string,exam:ExtraExam,sessionId:unknown,sectionIndex:unknown,
) {
  if(!validUUID(sessionId)||!Number.isInteger(sectionIndex))
    throw new ApplicationError("Invalid exam submission.",400);
  let latest:ExamTrackSession;
  try {
    latest=await retryAtomicUpdate<ExamTrackSession,ExamTrackSession>(
      ()=>kvGet<ExamTrackSession>(key(userId,exam)),
      current=>{
        if(!current||current.id!==sessionId||current.exam!==exam)
          throw new ApplicationError("This exam session is unavailable.",404);
        // Response loss after a successful submit must be safe to retry.
        if(current.completedAt || current.sectionIndex>(sectionIndex as number))
          return {result:current};
        if(current.sectionIndex!==sectionIndex)
          throw new ApplicationError("This is not the current exam section.",409);
        const {next}=gradeTrackSection(current);
        return {next,result:next};
      },
      (previous,next)=>kvCompareAndSet(key(userId,exam),previous,next,TTL_SECONDS),
    );
  }catch(error) {
    if(error instanceof AtomicConflictError)
      throw new ApplicationError("Exam was updated on another device. Retry.",409);
    throw error;
  }
  if(latest.completedAt) {
    const result=await archiveTrackResult(userId,latest);
    return {active:null,result};
  }
  return {active:publicTrackSession(latest),result:null};
}
export async function getTrackReview(
  userId:string,exam:ExtraExam,attemptId:unknown,
) {
  if(!validUUID(attemptId))throw new ApplicationError("Invalid attempt ID.",400);
  const history=await trackHistory(userId,exam);
  const found=history.find(item=>item.summary.id===attemptId);
  if(!found)throw new ApplicationError("Exam review was not found.",404);
  return found;
}
export function ensureTrackExam(exam:unknown):ExtraExam {
  if(!validTrackExam(exam))throw new ApplicationError("Choose EST I or ACT.",400);
  return exam;
}
