import type { StudentInsight } from "./teacher-intelligence.ts";

/** Transparent rules from authorized classroom results, not a diagnosis or AI prediction. */
export type SupportSuggestion = {
  studentId:string;
  studentName:string;
  reason:string;
  nextStep:string;
  severity:"action"|"observe"|"celebrate";
};
export function classroomSupportSuggestions(
  students: readonly StudentInsight[],
):SupportSuggestion[] {
  const result:SupportSuggestion[]=[];
  for(const student of students){
    if(student.overdue>0){
      result.push({
        studentId:student.id,studentName:student.name,severity:"action",
        reason:`${student.overdue} past-due ${student.overdue===1?"activity":"activities"} without a recorded submission`,
        nextStep:"Check whether the due date and access are correct, then offer a clear catch-up plan.",
      });
    }
    if(student.accuracy!==null && student.accuracy<65 && student.weakestSkill){
      result.push({
        studentId:student.id,studentName:student.name,severity:"action",
        reason:`Review answers show ${student.accuracy}% accuracy; recurring practice focus: ${student.weakestSkill}`,
        nextStep:`Review the explanation for ${student.weakestSkill}, then assign a short targeted practice set and check progress.`,
      });
    } else if(student.accuracy!==null && student.accuracy<65 && student.needsAttention){
      result.push({
        studentId:student.id,studentName:student.name,severity:"observe",
        reason:`Submitted answers currently show ${student.accuracy}% accuracy`,
        nextStep:"Check the questions attempted before deciding which lesson or practice is appropriate.",
      });
    }
    if(student.submitted===0 && student.overdue===0){
      result.push({
        studentId:student.id,studentName:student.name,severity:"observe",
        reason:"No completed classroom activities yet",
        nextStep:"Confirm the learner can access the classroom and knows how to start the first activity.",
      });
    }
    if(student.accuracy!==null && student.accuracy>=85 && student.overdue===0 && student.submitted>=2){
      result.push({
        studentId:student.id,studentName:student.name,severity:"celebrate",
        reason:`Consistent recorded classroom accuracy: ${student.accuracy}%`,
        nextStep:"Acknowledge progress and offer an appropriately challenging next activity.",
      });
    }
  }
  const priority={action:0,observe:1,celebrate:2};
  return result.sort((a,b)=>priority[a.severity]-priority[b.severity]||
    a.studentName.localeCompare(b.studentName) || a.reason.localeCompare(b.reason));
}
