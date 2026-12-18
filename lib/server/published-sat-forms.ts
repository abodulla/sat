import "server-only";
import { SECTION_PAIRS } from "../domain/section-sets";
import { examChoices,examNumeric,sectionChoices,sectionNumeric } from "./exam-bank";
import { publicSatForm,validCuratedSatForm,type CuratedSatForm } from "../domain/published-sat-forms";
import { PRACTICE_FORM_B } from "../domain/practice-form-b";
import { DEMO_SAT_FORM } from "../domain/demo-sat-form";

/**
 * Editorial registry: add a form only after checking redistribution rights and
 * importing the exact questions into the approved question bank. No generated
 * question sets may be presented as dated SAT forms.
 * Each form must contain all four ordered modules (27 / 27 / 22 / 22 items).
 */
const CURATED_FORMS:readonly CuratedSatForm[]=[DEMO_SAT_FORM,PRACTICE_FORM_B];
export function publishedForms(){
  const counts=new Map<string,number>();
  for(const form of CURATED_FORMS)counts.set(form.id,(counts.get(form.id)??0)+1);
  return CURATED_FORMS.filter(form=>counts.get(form.id)===1&&validCuratedSatForm(form,examChoices,examNumeric))
    .sort((a,b)=>Number(Boolean(a.demo))-Number(Boolean(b.demo))||b.examDate.localeCompare(a.examDate)||a.title.localeCompare(b.title));
}
export function sectionPairs(){
  return SECTION_PAIRS.filter(pair=>validCuratedSatForm(pair,sectionChoices,sectionNumeric));
}
export function listPublishedSatForms(){return publishedForms().map(publicSatForm);}
export function findPublishedSatForm(id:string){return [...publishedForms(),...sectionPairs()].find(form=>form.id===id);}
