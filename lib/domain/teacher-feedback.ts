/** Submission feedback is a private instructor note, not a public leaderboard entry. */
export function validateTeacherFeedback(input: unknown): string {
 if(typeof input!=="string") throw Error("Write text feedback.");
 const feedback=input.trim();
 if(feedback.length<3 || feedback.length>1000)
   throw Error("Teacher feedback must be 3–1,000 characters.");
 return feedback;
}
