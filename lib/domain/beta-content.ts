import { CONCEPT_LESSONS,conceptLessonSkill } from "./concepts.ts";
import { SAT_SKILLS } from "./sat-skills.ts";
import type { Question } from "./types.ts";
import type {MathInputQuestion} from "./math-response.ts";
import {addStarterVocabulary} from "./vocabulary.ts";

// Operational coverage thresholds. These do not confer rights or editorial approval.
export function betaContentTargets(practice:readonly Question[],diagnostic:readonly Question[],mastery:readonly Question[],exam:readonly Question[],numeric:readonly MathInputQuestion[]){
  const skills=SAT_SKILLS.length;
  const count=(pool:readonly Question[],min:number)=>SAT_SKILLS.filter(s=>
    pool.filter(q=>q.skill===s.id && q.category===s.domain && q.section===s.section).length>=min
  ).length;
  const metric=(name:string,actual:number,target:number)=>({name,actual,target,met:actual>=target});
  const domains=new Set(SAT_SKILLS.map(s=>s.domain));
  return [
    metric("Skills with six or more practice questions",count(practice,6),skills),
    metric("Skills with easy, medium and hard practice",SAT_SKILLS.filter(s=>new Set(practice.filter(q=>q.skill===s.id).map(q=>q.difficulty.toLowerCase())).size===3).length,skills),
    metric("Domains with two diagnostics per difficulty", [...domains].filter(d=>["easy","medium"].every(t=>diagnostic.filter(q=>q.category===d&&q.difficulty.toLowerCase()===t).length>=2)).length,domains.size),
    metric("Skills with five recovery and two reserved checks",count(mastery,7),skills),
    metric("Protected reading and writing choices",exam.filter(q=>q.section==="rw").length,54),
    metric("Protected math choices",exam.filter(q=>q.section==="math").length,32),
    metric("Protected numeric responses",numeric.length,12),
    metric("Skills with a linked lesson",SAT_SKILLS.filter(s=>CONCEPT_LESSONS.some(l=>conceptLessonSkill(l)===s.id)).length,skills),
    metric("Lessons with two explained checks",CONCEPT_LESSONS.filter(l=>l.checks.filter(q=>q.explanation.trim()).length>=2).length,CONCEPT_LESSONS.length),
    metric("Vocabulary cards with definitions and examples",addStarterVocabulary([]).filter(q=>q.definition.trim()&&q.example.trim()).length,40)
  ];
}
