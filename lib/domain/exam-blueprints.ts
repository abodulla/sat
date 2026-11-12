import type { Section } from "./types.ts";
export type ExamName = "sat";
export interface ExamBlueprint {
  id: ExamName; title: string; description: string; adaptive: boolean;
  sourceUrl: string;
  modules: readonly { title: string; section: Section; questions: number; minutes: number }[];
}
export const EXAM_BLUEPRINTS: readonly ExamBlueprint[] = [
  {
    id:"sat", title:"Digital SAT",adaptive:true,
    description:"The official SAT has adaptive second modules and includes Math student-produced responses. SAT Studio provides independently written SAT-style practice with adaptive-difficulty second modules and Math numeric responses. It does not reproduce College Board adaptive routing or offer calibrated official SAT scores.",
    sourceUrl:"https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
    modules:[
      {title:"Reading & Writing 1",section:"rw",questions:27,minutes:32},
      {title:"Reading & Writing 2",section:"rw",questions:27,minutes:32},
      {title:"Math 1",section:"math",questions:22,minutes:35},
      {title:"Math 2",section:"math",questions:22,minutes:35}
    ]
  }

];
export function examQuestionCoverage(
 blueprint: ExamBlueprint,
 bank: readonly {id:string;section:Section}[]
) {
 const available:Record<Section,number>={rw:0,math:0};
 const required:Record<Section,number>={rw:0,math:0};
 for(const section of ["rw","math"] as const) {
  available[section]=new Set(bank.filter(q=>q.section===section).map(q=>q.id)).size;
 }
 for(const module of blueprint.modules) required[module.section]+=module.questions;
 return {
  available,required,
  shortage:{rw:Math.max(0,required.rw-available.rw),math:Math.max(0,required.math-available.math)},
  questionCountReady:available.rw>=required.rw&&available.math>=required.math,
  totalQuestions:blueprint.modules.reduce((s,m)=>s+m.questions,0),
  totalMinutes:blueprint.modules.reduce((s,m)=>s+m.minutes,0)
 };
}
