import "server-only";
import { activeQuestions } from "../questions";
import { activeMathResponseQuestions } from "./sat-math-content";
import { publicSatForm,validCuratedSatForm,type CuratedSatForm } from "../domain/published-sat-forms";

/**
 * Editorial registry: add a form only after checking redistribution rights and
 * importing the exact questions into the approved question bank. No generated
 * question sets may be presented as dated SAT forms.
 * Each form must contain all four ordered modules (27 / 27 / 22 / 22 items).
 */
const CURATED_FORMS:readonly CuratedSatForm[]=[];
function publishedForms(){
  const counts=new Map<string,number>();
  for(const form of CURATED_FORMS)counts.set(form.id,(counts.get(form.id)??0)+1);
  return CURATED_FORMS.filter(form=>counts.get(form.id)===1&&validCuratedSatForm(form,activeQuestions,activeMathResponseQuestions))
    .sort((a,b)=>b.examDate.localeCompare(a.examDate)||a.title.localeCompare(b.title));
}
export function listPublishedSatForms(){return publishedForms().map(publicSatForm);}
export function findPublishedSatForm(id:string){return publishedForms().find(form=>form.id===id);}
