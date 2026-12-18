"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useLearningFeature } from "../useLearningFeature";
import { useMemo, useState } from "react";
import {
  ArrowRight, BookOpenCheck, Bookmark, BrainCircuit, Check, CheckCircle2,
  ChevronDown, ChevronLeft, ChevronRight, Circle, Eye, EyeOff, FileQuestion,
  Lightbulb, ListChecks, MessageCircle, RotateCcw, Search, Target, TrendingUp, X,
} from "lucide-react";
import { completedMistakes, filterCompletedMistakes, paginateCompletedMistakes, summarizeCompletedMistakes,
  type MistakeSectionFilter, type MistakeSourceFilter } from "@/lib/domain/completed-mistakes";
import { smartRevision } from "@/lib/domain/smart-revision";
import { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";
import {reviewSkill,skillLabel} from "@/lib/domain/review-skill";
import { analyzeSkillMastery } from "@/lib/domain/mastery";
import { CONCEPT_LESSONS,conceptLessonSkill } from "@/lib/domain/concepts";
import { fmtDate } from "@/features/academy/shared";
import type { MistakeReason } from "@/lib/domain/mistakes";
import type { StudioViewProps } from "../useStudioController";

type Props=Pick<StudioViewProps,"accountId"|"data"|"focusPractice"|"openTutor"|"openAgentForMistake"|"openLessonForMistake"|"saveBookmark"|"tagMistake">;
const REASONS=[
  {id:"unknown",label:"Not sure yet"},
  {id:"concept",label:"Didn't understand the concept"},
  {id:"evidence",label:"Misread or missed the evidence"},
  {id:"calculation",label:"Calculation or process error"},
  {id:"timing",label:"Ran out of time / rushed"},
  {id:"careless",label:"Missed a detail"},
] as const;
const sectionName=(section:"rw"|"math")=>section==="math"?"Math":"Reading & Writing";

export function MistakesView({accountId,data,focusPractice,openTutor,openAgentForMistake,openLessonForMistake,saveBookmark,tagMistake}:Props){
  const { t: ui } = useInterfaceLanguage();
  const [view,setView]=useState<"review"|"mastery">("review");
  const [section,setSection]=useState<MistakeSectionFilter>("all");
  const [source,setSource]=useState<MistakeSourceFilter>("all");
  const [category,setCategory]=useState("all");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(1);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [recoveryFilter,setRecoveryFilter]=useState<"all"|"open"|"verified">("all");
  const wrong=useMemo(()=>completedMistakes(data),[data]);
  const summary=useMemo(()=>summarizeCompletedMistakes(wrong),[wrong]);
  const access=useLearningFeature(accountId,"mastery.recovery");
  const skills=useMemo(()=>analyzeSkillMastery([
    ...data.practices.flatMap(item=>item.review??[]),
    ...(data.mockExams??[]).flatMap(exam=>exam.modules.flatMap(module=>module.review??[])),
  ]),[data.practices,data.mockExams]);
  const frequency=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const {review} of wrong)counts.set(review.category,(counts.get(review.category)??0)+1);
    return counts;
  },[wrong]);
  if(accountId && !access.result) return access.status;
  const cycles=access.result?.cycles ?? masteryRecoveryCycles(data);
  const queue=smartRevision(data,cycles);
  const topics=[...frequency.keys()].sort((a,b)=>(frequency.get(b)??0)-(frequency.get(a)??0)||a.localeCompare(b));
  const selectedCategory=topics.includes(category)?category:"all";
  const filtered=filterCompletedMistakes(wrong,{section,source,category:selectedCategory,query});
  const {entries,page:currentPage,pageCount}=paginateCompletedMistakes(filtered,page,1);
  const entry=entries[0];
  const review=entry?.review;
  const itemKey=entry?entry.session.source+":"+entry.session.id+":"+entry.review.id+":"+currentPage:"";
  const solutionOpen=expanded===itemKey;
  const saved=Boolean(review&&data.bookmarks?.some(item=>item.question.id===review.id));
  const currentCycle=review?cycles.find(cycle=>cycle.section===review.section&&cycle.category===review.category&&cycle.skill===reviewSkill(review)):undefined;
  const relatedLesson=review?CONCEPT_LESSONS.find(lesson=>lesson.category===review.category&&lesson.section===review.section&&(!reviewSkill(review)|| conceptLessonSkill(lesson)===reviewSkill(review))):undefined;
  const verified=cycles.filter(cycle=>cycle.status==="verified").length;
  const needsRecovery=cycles.length-verified;
  const visibleCycles=cycles.filter(cycle=>recoveryFilter==="all"||(recoveryFilter==="verified"?cycle.status==="verified":cycle.status!=="verified"));
  const hasFilters=section!=="all"||source!=="all"||selectedCategory!=="all"||query.trim()!=="";

  function resetPosition(){setPage(1);setExpanded(null);}
  function clearFilters(){setSection("all");setSource("all");setCategory("all");setQuery("");resetPosition();}
  function move(next:number){setPage(Math.min(pageCount,Math.max(1,next)));setExpanded(null);}
  function startTopic(topic:string,subject:"rw"|"math",fresh:boolean,skill?:string){
    focusPractice(topic,5,fresh,{section:subject,difficulty:"all",skill});
  }

  return <div className="mastery-workspace">
    <header className="mastery-workspace__header">
      <h2>{ui("Mistake-to-Mastery")}</h2>
      <p>{ui("Review mistakes and guesses, practice the underlying topics, and verify your improvement.")}</p>
    </header>
    <section className="mastery-workspace__metrics" aria-label={ui("Mistake and recovery statistics")}>
      {[
        {label:"Missed or guessed",value:summary.totalQuestions,detail:summary.sessions+" completed sessions",Icon:ListChecks,tone:"blue"},
        {label:"Topics to recover",value:needsRecovery,detail:"Fresh-question practice needed",Icon:Target,tone:"amber"},
        {label:"Verified topics",value:verified,detail:"Improvement confirmed",Icon:CheckCircle2,tone:"teal"},
      ].map(({label,value,detail,Icon,tone})=><div key={label} className="card mastery-workspace__metric" data-tone={tone}>
        <span className="mastery-workspace__metric-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
        <div><span>{ui(label)}</span><strong>{value}</strong><small>{ui(detail)}</small></div>
      </div>)}
    </section>
    <details className="card">
      <summary style={{cursor:"pointer"}}>{ui("Smart Revision Queue ·")} {queue.filter(q=>q.ready).length} {ui("due")}</summary>
      {queue.length===0&&<p>{ui("Complete a practice set or exam to schedule your first review.")}</p>}
      {queue.map(q=><div key={q.id} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",paddingBlock:10}}>
        <div><strong>{ui(q.label)}</strong><div>{ui(q.reason)} · {q.ready?ui("Due now"):new Date(q.due).toLocaleString()}</div></div>
        {q.ready&&<button className="btn secondary small" type="button" onClick={()=>startTopic(q.domain,q.section,true,q.id)}>{ui("Practice")} {ui(q.label)}</button>}
      </div>)}
    </details>
    <div className="mastery-workspace__tabs" role="group" aria-label={ui("Mistake-to-Mastery view")}>
      <button type="button" aria-pressed={view==="review"} onClick={()=>setView("review")}><BookOpenCheck size={18} aria-hidden="true"/> {ui("Review mistakes")}</button>
      <button type="button" aria-pressed={view==="mastery"} onClick={()=>setView("mastery")}><TrendingUp size={18} aria-hidden="true"/> {ui("Mastery & recovery")}</button>
    </div>
    {view==="review"?<section className="mastery-workspace__review" aria-label={ui("Completed mistake review")}>
      {wrong.length > 0 && <>
      <details className="card mastery-workspace__filters" open>
        <summary>{ui("Filter mistakes")} <ChevronDown size={17} aria-hidden="true"/></summary>
        <div className="mastery-workspace__filter-grid">
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-query">{ui("Search question")}</label>
            <div className="mastery-workspace__search"><Search size={17} aria-hidden="true"/><input id="mastery-query" type="search" value={query} placeholder={ui("Words from the question")} onChange={event=>{setQuery(event.target.value);resetPosition();}}/>
              {query&&<button type="button" aria-label={ui("Clear question search")} onClick={()=>{setQuery("");resetPosition();}}><X size={16} aria-hidden="true"/></button>}
            </div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-section">{ui("SAT section")}</label>
            <div className="mastery-workspace__select"><select id="mastery-section" value={section} onChange={event=>{setSection(event.target.value as MistakeSectionFilter);resetPosition();}}>
              <option value="all">{ui("All sections")}</option><option value="rw">{ui("Reading & Writing")}</option><option value="math">{ui("Math")}</option>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-source">{ui("Source")}</label>
            <div className="mastery-workspace__select"><select id="mastery-source" value={source} onChange={event=>{setSource(event.target.value as MistakeSourceFilter);resetPosition();}}>
              <option value="all">{ui("All completed work")}</option><option value="sat-exam">{ui("Completed SAT exams")}</option><option value="practice">{ui("Practice sessions")}</option>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-topic">{ui("Topic")}</label>
            <div className="mastery-workspace__select"><select id="mastery-topic" value={selectedCategory} onChange={event=>{setCategory(event.target.value);resetPosition();}}>
              <option value="all">{ui("All topics")}</option>{topics.map(topic=><option key={topic} value={topic}>{topic} ({frequency.get(topic)})</option>)}
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
        </div>
      </details>
      <div className="mastery-workspace__review-toolbar">
        <div><strong role="status" aria-live="polite">{filtered.length?`Mistake ${currentPage} of ${filtered.length}`:ui("No matching mistakes")}</strong>
          <span>{summary.examMistakes} {ui("SAT exam ·")} {summary.practiceMistakes} {ui("practice")}</span></div>
        {hasFilters&&filtered.length>0&&<button type="button" className="btn ghost small" onClick={clearFilters}><RotateCcw size={15} aria-hidden="true"/> {ui("Clear filters")}</button>}
      </div>
      </>}
      {entry&&review?<div className="mastery-workspace__review-layout">
        <article key={itemKey} className="card mastery-question" aria-labelledby="mastery-question-heading">
          <header className="mastery-question__header">
            <span className="mastery-question__number">{String(currentPage).padStart(2,"0")}</span>
            <div className="mastery-question__metadata"><strong>{review.category}</strong>
              <span>{sectionName(review.section)} · {entry.session.source==="sat-exam"?ui("Completed SAT exam"):review.answerType==="numeric"?ui("Numeric-entry practice"):ui("Practice session")} · {fmtDate(entry.session.date)}</span>
            </div>
            <button type="button" className="mastery-question__bookmark" aria-pressed={saved} aria-label={saved?ui("Remove saved question"):ui("Save question")} onClick={()=>saveBookmark(review)} title={saved?ui("Remove saved question"):ui("Save question")}><Bookmark size={20} fill={saved?"currentColor":"none"} aria-hidden="true"/></button>
          </header>
          <div className={`mastery-question__body${review.passage?.trim()?" has-passage":""}`}>
            {review.passage?.trim()&&<div className="mastery-question__passage" aria-label={ui("Question passage")} style={{whiteSpace:"pre-wrap"}}>{review.passage}</div>}
            <div className="mastery-question__content">
              {review.guessed && <span className="tag">{ui("Marked as a guess")}</span>}
              <h3 id="mastery-question-heading">{review.prompt}</h3>
              {review.answerType==="numeric"?<div className="mastery-question__numeric">
                <div data-result="wrong"><span><X size={16} aria-hidden="true"/> {ui("Your answer")}</span><strong>{review.numericResponse||"Skipped"}</strong></div>
                <div data-result="correct"><span><CheckCircle2 size={16} aria-hidden="true"/> {ui("Correct answer")}</span><strong>{review.numericAnswer||"Unavailable"}</strong></div>
              </div>:<>
                {review.selected<0&&<p className="mastery-question__skipped"><Circle size={15} aria-hidden="true"/> {ui("You skipped this question.")}</p>}
                <ol className="mastery-question__options" aria-label={ui("Answer choices")}>
                  {review.options.map((option,index)=>{
                    const correct=index===review.correct, chosen=index===review.selected;
                    return <li key={index} data-result={correct?"correct":chosen?"wrong":"neutral"}>
                      <span className="mastery-question__letter">{String.fromCharCode(65+index)}</span>
                      <span className="mastery-question__option-text">{option}</span>
                      {correct?<span className="mastery-question__option-status"><CheckCircle2 size={16} aria-hidden="true"/> {ui("Correct answer")}</span>:chosen?<span className="mastery-question__option-status"><X size={16} aria-hidden="true"/> {ui("Your answer")}</span>:null}
                    </li>;
                  })}
                </ol>
              </>}
            </div>
          </div>
          {solutionOpen&&<section id="mastery-explanation" className="mastery-question__solution" aria-label={ui("Mistake explanation")}>
            <h4><Lightbulb size={19} aria-hidden="true"/> {ui("Solution & explanation")}</h4>
            <p>{review.explanation||"No saved explanation is available for this question."}</p>
          </section>}
          <div className="mastery-question__footer">
            <button type="button" className="btn ghost" disabled={currentPage===1} onClick={()=>move(currentPage-1)}><ChevronLeft size={17} aria-hidden="true"/> {ui("Previous")}</button>
            <button type="button" className="btn secondary mastery-question__explain" aria-expanded={solutionOpen} aria-controls={solutionOpen?"mastery-explanation":undefined} onClick={()=>setExpanded(solutionOpen?null:itemKey)}>
              {solutionOpen?<EyeOff size={17} aria-hidden="true"/>:<Eye size={17} aria-hidden="true"/>}{solutionOpen?ui("Hide explanation"):ui("Explain this mistake")}
            </button>
            <button type="button" className="btn primary" disabled={currentPage===pageCount} onClick={()=>move(currentPage+1)}>{ui("Next mistake")} <ChevronRight size={17} aria-hidden="true"/></button>
          </div>
        </article>
        <aside className="mastery-workspace__aside">
          <section className="card mastery-workspace__reflection" aria-labelledby="mastery-reflection-title">
            <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><BrainCircuit size={21} aria-hidden="true"/></span><h3 id="mastery-reflection-title">{ui("Why did I miss it?")}</h3></div>
            <p>{ui("Choose your own reflection.")}</p>
            <div className="mastery-workspace__reason-options" role="group" aria-label={"Mistake cause for "+review.category}>
              {REASONS.map(reason=><button key={reason.id} type="button" aria-pressed={(data.mistakeReasons?.[review.id]??"unknown")===reason.id} onClick={()=>tagMistake(review.id,reason.id as MistakeReason)}>
                <span className="mastery-workspace__reason-mark">{(data.mistakeReasons?.[review.id]??"unknown")===reason.id&&<Check size={13} strokeWidth={2.7} aria-hidden="true"/>}</span><span>{ui(reason.label)}</span>
              </button>)}
            </div>
          </section>
          <section className="card mastery-workspace__next" aria-labelledby="mastery-next-title">
            <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><Target size={21} aria-hidden="true"/></span><h3 id="mastery-next-title">{ui("Recover this topic")}</h3></div>
            {reviewSkill(review)&&<p>{skillLabel(reviewSkill(review))}</p>}
            {currentCycle&&<div className="mastery-workspace__mini-progress">
              <div><strong>{Math.min(currentCycle.newCorrect,currentCycle.required)}/{currentCycle.required}</strong><span>{currentCycle.status==="verified"?ui("Improvement verified"):ui("New correct answers")}</span></div>
              <progress max={currentCycle.required} value={Math.min(currentCycle.required,currentCycle.newCorrect)} aria-label={review.category+" recovery progress"}/>
            </div>}
            <button type="button" className="btn primary" onClick={()=>startTopic(review.category,review.section,currentCycle?.status!=="verified",reviewSkill(review))}>{currentCycle?.status==="verified"?ui("Maintain this topic"):ui("Start fresh-question recovery")} <ArrowRight size={16} aria-hidden="true"/></button>
            {relatedLesson&&<button type="button" className="btn secondary" onClick={()=>openLessonForMistake(relatedLesson.id)}><BookOpenCheck size={16} aria-hidden="true"/> {ui("Study lesson:")} {relatedLesson.title}</button>}
            <button type="button" className="btn ghost" onClick={()=>openTutor("study",review.id)}><MessageCircle size={16} aria-hidden="true"/> {ui("Ask the SAT Study Tutor")}</button>
            <button type="button" className="btn ghost" aria-label={"Investigate this completed mistake with AI for "+review.category} onClick={()=>openAgentForMistake(review.id)}><BrainCircuit size={16} aria-hidden="true"/> {ui("Investigate with AI Agent")}</button>
          </section>
        </aside>
      </div>:<div className="card mastery-workspace__empty">
        <span className="mastery-workspace__empty-icon">{wrong.length===0?<CheckCircle2 size={32} aria-hidden="true"/>:<FileQuestion size={32} aria-hidden="true"/>}</span>
        <h3>{wrong.length===0?ui("No mistakes to review yet"):ui("No mistakes match your filters")}</h3>
        <p>{wrong.length===0?ui("Missed answers from completed practice and exams will appear here."):ui("Try a different topic, source, or search.")}</p>
        <button type="button" className="btn primary" onClick={wrong.length===0?()=>focusPractice("all"):clearFilters}>{wrong.length===0?ui("Start practice"):ui("Clear filters")} <ArrowRight size={16} aria-hidden="true"/></button>
      </div>}
    </section>:<div className="mastery-workspace__progress-view">
      <section className="card mastery-workspace__recovery" aria-label={ui("Mistake-to-Mastery practice verification")}>
        <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><Target size={22} aria-hidden="true"/></span><div><h3>{ui("Verify your improvement")}</h3><p>{ui("After a mistake or guess, answer five new questions in that exact skill correctly without help. Include a fresh answer in a separate session at least 48 hours after the first success.")}</p></div></div>
        <div className="mastery-workspace__recovery-filter" role="group" aria-label={ui("Recovery status")}>
          {([{id:"all",label:"All topics"},{id:"open",label:"In recovery"},{id:"verified",label:"Verified"}] as const).map(item=><button key={item.id} type="button" aria-pressed={recoveryFilter===item.id} onClick={()=>setRecoveryFilter(item.id)}>{ui(item.label)}</button>)}
        </div>
        <div className="mastery-workspace__recovery-grid">
          {visibleCycles.map(cycle=><article className="mastery-topic" key={cycle.section+":"+(cycle.skill??cycle.category)} data-verified={cycle.status==="verified"}>
            <div className="mastery-topic__top"><span className="mastery-topic__icon">{cycle.status==="verified"?<CheckCircle2 size={21} aria-hidden="true"/>:<Target size={21} aria-hidden="true"/>}</span><span>{sectionName(cycle.section)}</span></div>
            <h4>{skillLabel(cycle.skill)??cycle.category}</h4>
            <div className="mastery-topic__status"><strong>{cycle.status==="verified"?ui("Improvement verified"):cycle.status==="building"?ui("Building mastery"):ui("Practice needed")}</strong><span>{Math.min(cycle.newCorrect,cycle.required)}/{cycle.required}</span></div>
            <div className="mastery-topic__segments" aria-hidden="true">{Array.from({length:cycle.required},(_,index)=><span key={index} data-done={index<cycle.newCorrect}/>)}</div>
            <progress className="mastery-workspace__sr-only" max={cycle.required} value={Math.min(cycle.newCorrect,cycle.required)} aria-label={cycle.category+" recovery progress"}/>
            {cycle.status==="building" && cycle.checkAfter && <p>{ui("Independent check from")} {new Date(cycle.checkAfter).toLocaleString()}</p>}
            <p>{ui("Latest mistake or guess:")} {fmtDate(cycle.lastMistakeAt)} · {cycle.lastMistakeSource==="exam"?ui("SAT exam"):ui("Practice")}</p>
            <button type="button" className="btn secondary" onClick={()=>startTopic(cycle.category,cycle.section,cycle.status!=="verified",cycle.skill)}>{cycle.status==="verified"?ui("Maintain this skill"):ui("Start fresh-question recovery")} <ArrowRight size={16} aria-hidden="true"/></button>
          </article>)}
        </div>
        {visibleCycles.length===0&&<p className="mastery-workspace__empty-note">{cycles.length===0?ui("Recovery topics appear after your first completed mistake."):ui("No topics match this status.")}</p>}
        <p className="mastery-workspace__fine-print">{ui("Repeated questions and correct exam answers do not count toward recovery. This is a learning guideline, not an official SAT score.")}</p>
      </section>
      <section className="card mastery-workspace__skills" aria-label={ui("Skill mastery")}>
        <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><TrendingUp size={22} aria-hidden="true"/></span><div><h3>{ui("Topic proficiency")}</h3><p>{ui("Based on completed answers. Proficiency requires at least eight answers and 85% accuracy.")}</p></div></div>
        {skills.length>0?<div className="mastery-workspace__skill-grid">{skills.map(skill=><article className="mastery-skill" key={skill.section+":"+(skill.skill??skill.category)} data-mastery={skill.mastery}>
          <div className="mastery-skill__header"><div><span>{sectionName(skill.section)}</span><h4>{skillLabel(skill.skill)??skill.category}</h4></div><strong>{skill.accuracy}%</strong></div>
          <progress max={100} value={skill.accuracy} aria-label={skill.category+" accuracy"}/>
          <div className="mastery-skill__label"><span>{skill.correct}/{skill.attempted} {ui("correct")}</span><strong>{skill.mastery.replace("-"," ")}</strong></div>
          <p>{skill.nextAction}</p>
          <button type="button" className="btn ghost small" onClick={()=>startTopic(skill.category,skill.section,false,skill.skill)}>{ui("Practice this skill")} <ArrowRight size={15} aria-hidden="true"/></button>
        </article>)}</div>:<p className="mastery-workspace__empty-note">{ui("Complete a practice session to see topic proficiency.")}</p>}
      </section>
    </div>}
  </div>;
}
