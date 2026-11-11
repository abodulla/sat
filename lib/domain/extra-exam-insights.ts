import type {ExtraAttempt,ExtraExam,ExtraSection} from "./extra-exam-practice.ts";
import {EXTRA_SECTIONS} from "./extra-exam-practice.ts";
/** From independently submitted original mini-drills, not official scaled scores. */
export function extraExamProgressSnapshot(records:readonly ExtraAttempt[]){
  const exams=(["est-i","act"] as const).map(exam=>{
    const sessions=records.filter(record=>record.exam===exam &&
      Number.isInteger(record.correct) && Number.isInteger(record.total) &&
      record.total>0 && record.correct>=0 && record.correct<=record.total);
    const sections=EXTRA_SECTIONS[exam].map(section=>{
      const attempts=sessions.filter(item=>item.section===section);
      const correct=attempts.reduce((sum,item)=>sum+item.correct,0);
      const total=attempts.reduce((sum,item)=>sum+item.total,0);
      return {section,sessions:attempts.length,correct,total,
        accuracy:total?Math.round(100*correct/total):null};
    });
    return {exam,sessions:sessions.length,sections};
  });
  return {
    exams,recordCount:records.length,
    note:"This reflects saved original EST I and ACT mini-drill answers only. It cannot establish an official score or identify a verified learning disability.",
  };
}
/** Shared read-only shape for server-backed progress cards. */
export type ExtraExamProgress = ReturnType<typeof extraExamProgressSnapshot>["exams"][number];
