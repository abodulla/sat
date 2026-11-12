import { EXTRA_SECTIONS, type ExtraExam, type ExtraSection } from "./extra-exam-practice.ts";
import type { ExtraExamProgress } from "./extra-exam-insights.ts";

/** Each exam has a private, durable study record: never reuse SAT workspace goals. */
export type ExamStudySettings = {
  exam:ExtraExam;
  weeklyMinutes:number;
  completed:Partial<Record<ExtraSection,string>>;
  updatedAt:string;
};
export const initialExamStudy=(exam:ExtraExam):ExamStudySettings=>({
  exam,weeklyMinutes:120,completed:{},updatedAt:"",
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
export function suggestedExamSections(exam:ExtraExam,progress:ExtraExamProgress|null) {
  const stats=EXTRA_SECTIONS[exam].map(section=>{
    const metric=progress?.sections.find(item=>item.section===section);
    return {section,sessions:metric?.sessions??0,
      accuracy:metric?.accuracy??null};
  });
  // Prioritize never-practiced content, then least-practiced areas; no invented mastery.
  return stats.sort((a,b)=>a.sessions-b.sessions||
    (a.accuracy??100)-(b.accuracy??100));
}
