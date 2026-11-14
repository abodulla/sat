/** Submission feedback is a private instructor note, not a public leaderboard entry. */
export function validateTeacherFeedback(input: unknown): string {
 if(typeof input!=="string") throw Error("Write text feedback.");
 const feedback=input.trim();
 if(feedback.length<3 || feedback.length>1000)
   throw Error("Teacher feedback must be 3–1,000 characters.");
 return feedback;
}

export type ConfirmedTeacherFeedback = {
 id:string;
 teacherFeedback:string;
 feedbackRevision:string|null;
};

/** A successful HTTP status alone does not prove the instructor's exact
 * note was saved. Validate the submission, text and server revision.
 */
export function confirmedTeacherFeedbackSave(
 response:unknown,submissionId:string,feedback:string,
):ConfirmedTeacherFeedback|null {
 if(!response||typeof response!=="object"||Array.isArray(response))return null;
 const outer=response as Record<string,unknown>;
 const saved=outer.feedback;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))return null;
 const item=saved as Record<string,unknown>;
 if(item.id!==submissionId||item.teacherFeedback!==feedback||
   (item.feedbackRevision!==null&&(
     typeof item.feedbackRevision!=="string"||
     !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
       .test(item.feedbackRevision))))return null;
 return {
   id:submissionId,teacherFeedback:feedback,
   feedbackRevision:item.feedbackRevision as string|null,
 };
}

