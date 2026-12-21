import { reviewSkill } from "./review-skill.ts";
import type { SatSkill } from "./sat-skills.ts";
import type { Data, ReviewItem } from "./types.ts";
/**
 * Verified improvement requires *new* correct practice questions after the
 * latest mistake. Completed SAT-style exams may reveal gaps but cannot
 * themselves satisfy the independent practice-recovery check.
 *
 * This is formative progress, not an official SAT proficiency measure.
 */
export type MasteryRecovery = {
  section: "rw" | "math";
  category: string;
  skill?: SatSkill;
  lastMistakeAt: string;
  lastMistakeSource: "practice" | "exam";
  mistakenQuestionId: string;
  checkAfter?: string;
  newCorrect: number;
  required: number;
  status: "needs-retry" | "building" | "verified";
};
/** Reserve the last two items for a delayed independent check. This is also
 * used for agent recommendations so they cannot promise unreleased items. */
export function recoveryPool<T extends { skill?: string; id: string }>(
  items: readonly T[], cycle: MasteryRecovery, now = Date.now(),
) {
  const pool = items.filter(q => q.skill === cycle.skill && q.id.startsWith("mastery-"));
  return cycle.checkAfter && now >= Date.parse(cycle.checkAfter) ? pool : pool.slice(0, -2);
}

type ReviewEvent = {
  at: number;
  date: string;
  source: "practice" | "exam";
  diagnostic?:boolean;
  sessionId: string;
  review: ReviewItem;
};
export function masteryRecoveryCycles(
  data: Pick<Data,"practices"> & Partial<Pick<Data,"mockExams">>,
  required = 5,
): MasteryRecovery[] {
  const events:ReviewEvent[]=[];
  for(const practice of data.practices){
    const at=Date.parse(practice.date);
    if(!Number.isFinite(at) || !Array.isArray(practice.review))continue;
    for(const review of practice.review){
      events.push({at,date:practice.date,source:"practice",
        sessionId:practice.id,diagnostic:practice.kind==="diagnostic",review});
    }
  }
  for(const exam of data.mockExams??[]){
    const at=Date.parse(exam.completedAt);
    if(!Number.isFinite(at) || !Array.isArray(exam.modules))continue;
    for(const module of exam.modules){
      for(const review of module.review??[]){
        events.push({at,date:exam.completedAt,source:"exam",
          sessionId:exam.id,review});
      }
    }
  }
  // Never depend on the persistence order of imported sessions. Same-time
  // exam misses are considered before any same-time practice, but even then
  // same-timestamp answers cannot prove post-mistake improvement.
  events.sort((a,b)=>a.at-b.at ||
    Number(a.source==="practice")-Number(b.source==="practice") ||
    a.sessionId.localeCompare(b.sessionId));
  const cycles=new Map<string,MasteryRecovery>();
  const firstSession=new Map<string,string>();
  const everSeen=new Map<string,Set<string>>();
  for(const event of events){
    const review=event.review;
    if(!review || (review.section!=="rw"&&review.section!=="math") ||
       typeof review.category!=="string" || !review.category.trim() ||
       typeof review.id!=="string" || !review.id ||
       typeof review.isCorrect!=="boolean")continue;
    const category=review.category.trim();
    const skill=reviewSkill(review);
    const key=JSON.stringify([review.section,category,skill]);
    const previous=everSeen.get(key)??new Set<string>();
    const alreadyAttempted=previous.has(review.id);
    if(!review.isCorrect || review.guessed===true || review.reviewRequested===true){
      cycles.set(key,{
        section:review.section,category,...(skill?{skill}:{}),
        lastMistakeAt:event.date,lastMistakeSource:event.source,
        mistakenQuestionId:review.id,
        newCorrect:0,required,status:"needs-retry",
      });
    }else{
      const cycle=cycles.get(key);
      if(skill && cycle && !review.assisted && !event.diagnostic && event.source==="practice" &&
         event.at>Date.parse(cycle.lastMistakeAt) &&
         review.id!==cycle.mistakenQuestionId && !alreadyAttempted){
        if(!cycle.newCorrect){
          firstSession.set(key,event.sessionId);
          cycle.checkAfter=new Date(event.at+48*60*60*1000).toISOString();
        }
        cycle.newCorrect++;
        if(cycle.status!=="verified") cycle.status=cycle.newCorrect>=cycle.required &&
          event.sessionId!==firstSession.get(key) && event.at>=Date.parse(cycle.checkAfter!)
            ? "verified":"building";
      }
    }
    previous.add(review.id);
    everSeen.set(key,previous);
  }
  return [...cycles.values()]
    .sort((a,b)=>Number(a.status==="verified")-Number(b.status==="verified") ||
      a.newCorrect-b.newCorrect || a.category.localeCompare(b.category));
}
