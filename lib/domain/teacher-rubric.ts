/** Human-reviewed process rubric. This score does not replace automated quiz results. */
export const RUBRIC_CRITERIA = ["reasoning","accuracy","clarity","completion"] as const;
export type RubricCriterion = typeof RUBRIC_CRITERIA[number];
export type RubricScores = Record<RubricCriterion,number>;
export type RubricAssessment = {
  scores:RubricScores;
  total:number;
  maximum:16;
  comment:string;
  gradedAt:string;
  /** Unique revision for safe instructor edits; absent on legacy assessments. */
  revision?:string;
};
export function validateRubric(input:unknown,gradedAt=new Date().toISOString()):RubricAssessment {
  if(!input||typeof input!=="object"||Array.isArray(input))
    throw new Error("Provide rubric scores for each criterion.");
  const data=input as Record<string,unknown>;
  const raw=data.scores;
  if(!raw||typeof raw!=="object"||Array.isArray(raw))
    throw new Error("Enter all rubric scores.");
  const source=raw as Record<string,unknown>;
  const scores={} as RubricScores;
  for(const key of RUBRIC_CRITERIA){
    const n=source[key];
    if(typeof n!=="number"||!Number.isInteger(n)||n<0||n>4)
      throw new Error("Each rubric criterion must be a whole number from 0 to 4.");
    scores[key]=n;
  }
  const comment=typeof data.comment==="string"?data.comment.trim():"";
  if(comment.length>600)throw new Error("Rubric comments must be 600 characters or fewer.");
  return {
    scores,
    total:RUBRIC_CRITERIA.reduce((sum,key)=>sum+scores[key],0),
    maximum:16,
    comment,
    gradedAt,
  };
}

/** A retried identical assessment must not rotate the saved rubric revision. */
export function sameRubricContent(
  prior:RubricAssessment|undefined,
  proposed:RubricAssessment,
):boolean {
  return Boolean(prior && prior.comment===proposed.comment &&
    RUBRIC_CRITERIA.every(key=>prior.scores[key]===proposed.scores[key]));
}
