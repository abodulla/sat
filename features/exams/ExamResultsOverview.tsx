"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {
  ArrowRight,CalendarDays,CheckCircle2,ChartNoAxesCombined,MessageCircle,Target,Timer,
} from "lucide-react";
import type {MockExamResult} from "@/lib/domain/exam-types";

export type StudentNextPage="mistakes"|"plan"|"tutor";
type Props={
  result:MockExamResult;
  onBack:()=>void;
  onOpenStudentPage?:(page:StudentNextPage)=>void;
};
function examLabel(format:MockExamResult["format"]){
  switch(format){
    case "sat-adaptive":return "Adaptive-difficulty SAT-length practice";
    case "sat-practice":return "SAT-length practice";
    case "adaptive-practice":return "Compact adaptive-difficulty practice";
    default:return "Compact SAT-style mock";
  }
}
export function ExamResultsOverview({result,onBack,onOpenStudentPage}:Props){
  const { t: ui } = useInterfaceLanguage();
  const accuracy=result.total?Math.round(result.correct/result.total*100):0;
  const minutes=Math.round(result.seconds/60);
  const missed=Math.max(0,result.total-result.correct);
  const sections=[
    {id:"rw" as const,label:"Reading & Writing"},
    {id:"math" as const,label:"Math"},
  ].map(({id,label})=>{
    const modules=result.modules.filter(module=>module.section===id);
    const correct=modules.reduce((sum,module)=>sum+module.correct,0);
    const total=modules.reduce((sum,module)=>sum+module.total,0);
    return {id,label,correct,total,accuracy:total?Math.round(correct/total*100):0};
  }).filter(section=>section.total>0);
  return <div className="exam-results-overview">
    <header className="exam-results-heading">
      <span><CheckCircle2 size={15}/> {ui("ASSESSMENT COMPLETE")}</span>
      <h2>{ui("Your exam results")}</h2>
      <p>{result.publishedForm?result.publishedForm.form.title+(result.publishedForm.section?" · "+(result.publishedForm.section==="math"?"Math":"Reading & Writing"):result.publishedForm.moduleIndex!==undefined?" · "+result.modules[0]?.title:""):examLabel(result.format)} · {new Date(result.completedAt).toLocaleDateString()}{ui(". This result measures accuracy on SAT Studio practice questions, not an official or predicted SAT scaled score.")}</p>
    </header>
    <section className="exam-results-metrics" aria-label={ui("Practice result summary")}>
      <div className="exam-results-metric">
        <span><CheckCircle2 size={18}/> {ui("Correct answers")}</span>
        <strong>{result.correct}<small>/{result.total}</small></strong>
        <p>{result.modules.length===1?ui("One submitted module"):ui("Across all submitted modules")}</p>
      </div>
      <div className="exam-results-metric">
        <span><Target size={18}/> {ui("Practice accuracy")}</span>
        <strong>{accuracy}%</strong>
        <p>{ui("Independent practice — not SAT scoring")}</p>
      </div>
      <div className="exam-results-metric">
        <span><ChartNoAxesCombined size={18}/> {ui("To review")}</span>
        <strong>{missed}</strong>
        <p>{ui("Missed or unanswered questions")}</p>
      </div>
      <div className="exam-results-metric">
        <span><Timer size={18}/> {ui("Answering time")}</span>
        <strong>{minutes}<small> {ui("min")}</small></strong>
        <p>{ui("Total time in scored modules")}</p>
      </div>
    </section>
    <section className="exam-results-section-breakdown" aria-label={ui("Section performance")}>
      <h3>{ui("Section performance")}</h3>
      <div className="exam-results-section-grid">
        {sections.map(section=>(
          <article className="exam-results-section-card" key={section.id}>
            <div className="exam-results-section-heading">
              <strong>{section.label}</strong>
              <span>{section.correct}/{section.total} · {section.accuracy}%</span>
            </div>
            <progress max={100} value={section.accuracy}
              aria-label={section.label+": "+section.correct+" of "+section.total+" correct, "+section.accuracy+" percent accuracy"}/>
          </article>
        ))}
      </div>
      <p className="muted">{ui("These are observed results from this attempt, not scaled SAT section scores.")}</p>
    </section>
    <section className="exam-results-next" aria-label={ui("Continue learning from your results")}>
      <div>
        <span>{ui("WHAT TO DO NEXT")}</span>
        <h3>{ui("Start with the questions you missed.")}</h3>
        <p>{ui("Use the review below to find unanswered or incorrect responses. Then revisit the relevant skill with a short, focused study session.")}</p>
      </div>
      <div className="exam-results-next-actions">
        {onOpenStudentPage&&<>
          <button type="button" className="btn secondary"
            onClick={()=>onOpenStudentPage("mistakes")}>
            <Target size={15}/> {ui("Open Mistake-to-Mastery")}
          </button>
          <button type="button" className="btn secondary"
            onClick={()=>onOpenStudentPage("plan")}>
            <CalendarDays size={15}/> {ui("Build study plan")}
          </button>
          <button type="button" className="btn secondary"
            onClick={()=>onOpenStudentPage("tutor")}>
            <MessageCircle size={15}/> {ui("Ask SAT Study Tutor")}
          </button>
        </>}
        <button type="button" className="btn ghost"
          onClick={onBack}>{ui("Back to exam catalog")} <ArrowRight size={15}/></button>
      </div>
    </section>
  </div>;
}
