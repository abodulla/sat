/** Shared authoring rules for SAT instructor-owned classroom questions. */
export type ActivitySection="rw"|"math"|"all";
export type ActivityDifficulty="all"|"easy"|"medium"|"hard";

export function distinctQuestionChoices(options:readonly string[]):boolean {
  if(options.length!==4||options.some(v=>typeof v!=="string"||!v.trim()))
    return false;
  const normalized=options.map(value=>
    value.normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase()
  );
  return new Set(normalized).size===4;
}

/** A section-specific quiz must not include another section's questions,
 * and a difficulty-specific quiz must not secretly include another level.
 */
export function questionMatchesActivity(
  activity:{section:ActivitySection;difficulty:ActivityDifficulty},
  question:{section:"rw"|"math";difficulty:string},
):boolean {
  if(activity.section!=="all"&&question.section!==activity.section)return false;
  if(activity.difficulty!=="all"&&
     question.difficulty.toLowerCase()!==activity.difficulty)return false;
  return true;
}
