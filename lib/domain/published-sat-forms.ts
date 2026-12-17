import type { PublishedSatAttempt, PublishedSatForm } from "./exam-types.ts";

export interface CuratedSatForm extends PublishedSatForm {
  /** Editorial record confirming the rights to distribute these exact items. Never returned to the client. */
  rightsReview: string;
  /** Ordered question IDs for R&W 1, R&W 2, Math 1, Math 2, respectively. */
  questionSets: readonly (readonly string[])[];
}
const validId=(value:unknown):value is string=>typeof value==="string"&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
const validLabel=(value:unknown,max:number):value is string=>typeof value==="string"&&value.trim().length>0&&value.length<=max;
function validDate(value:unknown):value is string{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const time=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
}
export function isSatFormModuleIndex(value:unknown):value is number{
  return typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<4;
}
export function normalizePublishedSatAttempt(value:unknown):PublishedSatAttempt|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const input=value as Record<string,unknown>;
  if(!input.form||typeof input.form!=="object"||Array.isArray(input.form))return null;
  const form=input.form as Record<string,unknown>;
  if(!validId(form.id)||!validLabel(form.title,160)||!validDate(form.examDate)||
    (form.region!=="International"&&form.region!=="US")||!validLabel(form.formCode,40)||
    (form.demo!==undefined&&form.demo!==true)||
    (input.section!==undefined && (input.moduleIndex!==undefined || (input.section!=="rw" && input.section!=="math"))) ||
    (input.moduleIndex!==undefined&&!isSatFormModuleIndex(input.moduleIndex)))return null;
  return {form:{id:form.id,title:form.title,examDate:form.examDate,region:form.region,formCode:form.formCode,...(form.demo===true?{demo:true as const}:{})},
    ...(input.section==="rw" || input.section==="math"?{section:input.section}:{}),
    ...(isSatFormModuleIndex(input.moduleIndex)?{moduleIndex:input.moduleIndex}:{})};
}
export function publicSatForm(form:CuratedSatForm):PublishedSatForm{
  return {id:form.id,title:form.title,examDate:form.examDate,region:form.region,formCode:form.formCode,...(form.demo?{demo:true as const}:{})};
}
/** An incomplete, duplicate, future-dated, unapproved, or unavailable form never becomes launchable. */
export function validCuratedSatForm(
  form:CuratedSatForm,
  choices:readonly {id:string;section:"rw"|"math"}[],
  numeric:readonly {id:string}[],
  today=new Date().toISOString().slice(0,10),
):boolean{
  if(!normalizePublishedSatAttempt({form})||(!form.demo&&form.examDate>today)||!form.rightsReview.trim()||
    form.questionSets.length!==4)return false;
  const byId=new Map(choices.map(q=>[q.id,q.section]));
  const numericIds=new Set(numeric.map(q=>q.id));
  const ids=form.questionSets.flat();
  if(ids.length!==98||new Set(ids).size!==98)return false;
  return form.questionSets.every((set,index)=>{
    const section=index<2?"rw":"math";
    return set.length===(index<2?27:22)&&set.every(id=>
      section==="rw"?byId.get(id)==="rw"&&!numericIds.has(id):
        (byId.get(id)==="math"&&!numericIds.has(id))||(!byId.has(id)&&numericIds.has(id))
    );
  });
}
