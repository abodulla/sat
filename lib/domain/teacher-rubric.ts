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

/** A 200 status does not guarantee the server persisted the exact rubric.
 * The instructor can only treat a save as confirmed once the assessment
 * identifies this submission and echoes the complete graded content.
 */
export function confirmedTeacherRubricSave(
 response:unknown,submissionId:string,scores:RubricScores,comment:string,
):{id:string;revision:string|null}|null {
 if(!response||typeof response!=="object"||Array.isArray(response))return null;
 const result=(response as Record<string,unknown>).assessment;
 if(!result||typeof result!=="object"||Array.isArray(result))return null;
 const assessment=result as Record<string,unknown>;
 if(assessment.id!==submissionId)return null;
 const saved=assessment.teacherRubric;
 if(!saved||typeof saved!=="object"||Array.isArray(saved))return null;
 const rubric=saved as Record<string,unknown>;
 const actualScores=rubric.scores;
 if(!actualScores||typeof actualScores!=="object"||Array.isArray(actualScores))return null;
 const confirmedScores=actualScores as Record<string,unknown>;
 if(RUBRIC_CRITERIA.some(key=>confirmedScores[key]!==scores[key]) ||
   rubric.comment!==comment.trim() || rubric.maximum!==16 ||
   rubric.total!==RUBRIC_CRITERIA.reduce((sum,key)=>sum+scores[key],0) ||
   typeof rubric.gradedAt!=="string" ||
   !Number.isFinite(Date.parse(rubric.gradedAt)))return null;
 const revision=rubric.revision;
 if(revision!==undefined&&(typeof revision!=="string"||
   !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
   .test(revision)))return null;
 return {id:submissionId,revision:typeof revision==="string"?revision:null};
}

