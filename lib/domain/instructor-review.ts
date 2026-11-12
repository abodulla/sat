/** Instructor-only feedback checklist: objective questions are already
 * auto-graded. Count submitted work that has not received optional teacher
 * feedback or a rubric, without exposing students outside their class.
 */
export type SubmissionFeedbackState={
  teacherFeedback?:string;teacherRubric?:unknown;
};
export function submissionsAwaitingFeedback(
  submissions:readonly SubmissionFeedbackState[],
):number{
  return submissions.filter(item=>!item.teacherRubric &&
    !item.teacherFeedback?.trim()).length;
}
