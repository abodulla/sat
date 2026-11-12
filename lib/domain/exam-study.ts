import { EXTRA_SECTIONS, type ExtraExam, type ExtraSection } from "./extra-exam-metadata.ts";
import type { ExtraExamProgress } from "./extra-exam-insights.ts";
import type { ExamTrackSummary } from "./exam-tracks.ts";
import { lessonById } from "./exam-lessons.ts";

/** Each exam has a private, durable study record: never reuse SAT workspace goals. */
export type ExamStudySettings = {
  exam:ExtraExam;
  weeklyMinutes:number;
  completed:Partial<Record<ExtraSection,string>>;
  /** Optional for compatibility with existing saved study records. */
  lessons?:Record<string,string>;
  updatedAt:string;
};
export const initialExamStudy=(exam:ExtraExam):ExamStudySettings=>({
  exam,weeklyMinutes:120,completed:{},lessons:{},updatedAt:"",
});
export function updateExamStudy(
  current:ExamStudySettings,exam:ExtraExam,action:unknown,
  details:Record<string,unknown>,updatedAt:string,
):ExamStudySettings {
  if(current.exam!==exam)throw Error("Cannot edit another exam's study plan.");
  if(action==="goal"){
    if(!Number.isInteger(details.weeklyMinutes) ||
      (details.weeklyMinutes as number)<30 ||
      (details.weeklyMinutes as number)>600 ||
      (details.weeklyMinutes as number)%30!==0)
      throw Error("Choose a weekly goal between 30 and 600 minutes in 30-minute steps.");
    return {...current,weeklyMinutes:details.weeklyMinutes as number,updatedAt};
  }
  if(action==="lesson-complete"||action==="lesson-reset"){
    const item=lessonById(exam,details.lessonId);
    if(!item)throw Error("Choose a lesson belonging to this exam.");
    const lessons={...current.lessons};
    if(action==="lesson-complete")lessons[item.id]=updatedAt;
    else delete lessons[item.id];
    return {...current,lessons,updatedAt};
  }
  if(action==="complete"||action==="reset"){
    const section=details.section;
    if(typeof section!=="string"||!EXTRA_SECTIONS[exam].includes(section as ExtraSection))
      throw Error("Choose a section belonging to the current exam.");
    const completed={...current.completed};
    if(action==="complete")completed[section as ExtraSection]=updatedAt;
    else delete completed[section as ExtraSection];
    return {...current,completed,updatedAt};
  }
  throw Error("Unknown study-plan action.");
}
/** Read-only, exam-specific section analytics from independently retained histories.
 * The drill and timed histories are limited windows and may repeat questions.
 * They are not official scaled scores or verified mastery measurements.
 */
export function examLearningSectionInsights(
  exam:ExtraExam,progress:ExtraExamProgress|null,
  recentTimedExams:readonly ExamTrackSummary[]=[],
) {
  const valid=(correct:number,total:number)=>Number.isInteger(correct)&&
    Number.isInteger(total)&&total>0&&correct>=0&&correct<=total;
  return EXTRA_SECTIONS[exam].map(section=>{
    const drill=progress?.exam===exam
      ?progress.sections.find(item=>item.section===section):undefined;
    const drillCorrect=drill&&valid(drill.correct,drill.total)?drill.correct:0;
    const drillTotal=drill&&valid(drill.correct,drill.total)?drill.total:0;
    const drillSessions=drillTotal>0&&drill&&Number.isInteger(drill.sessions)&&drill.sessions>=0
      ?drill.sessions:0;
    const timed=recentTimedExams
      .filter(result=>result.exam===exam)
      .flatMap(result=>result.sections)
      .filter(item=>item.section===section&&valid(item.correct,item.total));
    const timedCorrect=timed.reduce((sum,item)=>sum+item.correct,0);
    const timedTotal=timed.reduce((sum,item)=>sum+item.total,0);
    const correct=drillCorrect+timedCorrect,total=drillTotal+timedTotal;
    return {
      section,drillSessions,timedSessions:timed.length,
      sessions:drillSessions+timed.length,
      drillCorrect,drillTotal,timedCorrect,timedTotal,correct,total,
      drillAccuracy:drillTotal?Math.round(100*drillCorrect/drillTotal):null,
      timedAccuracy:timedTotal?Math.round(100*timedCorrect/timedTotal):null,
      accuracy:total?Math.round(100*correct/total):null,
    };
  });
}
/** Unmeasured sections first, then weakest observed combined accuracy. */
export function suggestedExamSections(
  exam:ExtraExam,progress:ExtraExamProgress|null,
  recentTimedExams:readonly ExamTrackSummary[]=[],
) {
  return examLearningSectionInsights(exam,progress,recentTimedExams).sort((a,b)=>
    Number(a.total>0)-Number(b.total>0) ||
    (a.accuracy??101)-(b.accuracy??101) ||
    a.sessions-b.sessions);
}
