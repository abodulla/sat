/** Deterministically pick a SAT topic for a fresh recovery session using
 * only the learner's saved, already graded practice answers.
 * A recommendation is not a diagnosis or an official SAT score estimate.
 */
import {reviewSkill} from "./review-skill.ts";
export type CompletedReview={
  id?:string;skill?:string;
  section:"rw"|"math";
  category:string;
  isCorrect:boolean; guessed?:boolean; assisted?:boolean; reviewRequested?:boolean;
};
export type MissedPracticeFocus={
  skill?:string;
  section:"rw"|"math";category:string;
  missed:number;attempted:number;
};
export function nextMissedPracticeFocus(
  reviews:readonly CompletedReview[],
):MissedPracticeFocus|null{
  const grouped=new Map<string,MissedPracticeFocus>();
  for(const item of reviews){
    if(!item || (item.section!=="rw"&&item.section!=="math") ||
      typeof item.category!=="string"||!item.category.trim()||
      typeof item.isCorrect!=="boolean")continue;
    const category=item.category.trim();
    const skill=reviewSkill(item);
    const key=JSON.stringify([item.section,category,skill]);
    const old=grouped.get(key);
    const value=old??{section:item.section,category,...(skill?{skill}:{}),missed:0,attempted:0};
    value.attempted++;
    if(!item.isCorrect || item.guessed===true || item.assisted===true || item.reviewRequested===true)value.missed++;
    grouped.set(key,value);
  }
  return [...grouped.values()].filter(item=>item.missed>0)
    .sort((a,b)=>b.missed-a.missed ||
      (b.missed/b.attempted)-(a.missed/a.attempted) ||
      a.category.localeCompare(b.category))[0]??null;
}
