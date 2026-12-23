"use client";

import { useLearningFeature } from "../useLearningFeature";
import { useMemo, useState } from "react";
import {
  ArrowRight, BookOpenCheck, Bookmark, BrainCircuit, Check, CheckCircle2,
  ChevronDown, ChevronLeft, ChevronRight, Circle, Eye, EyeOff, FileQuestion,
  Lightbulb, ListChecks, MessageCircle, RotateCcw, Search, Target, TrendingUp, X,
} from "lucide-react";
import { completedMistakes, filterCompletedMistakes, paginateCompletedMistakes, summarizeCompletedMistakes,
  type ReviewFilter, type MistakeSectionFilter, type MistakeSourceFilter } from "@/lib/domain/completed-mistakes";
import { completedLearningSessions } from "@/lib/domain/learning-evidence";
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
const suggestedCorrection: Record<MistakeReason, string> = {
  unknown: "Read the explanation and find the first point where your reasoning differs.",
  concept: "Explain the rule in your own words before trying a new question.",
  evidence: "Point to the precise detail that supports your answer. Check that each claim follows from it.",
  calculation: "Rework each step and substitute the result into the original conditions.",
  timing: "Try a new question untimed. Once the method is clear, repeat the skill under time pressure.",
  careless: "Underline what the question asks and check each condition before choosing.",
};
const sectionName=(section:"rw"|"math")=>section==="math"?"Math":"Reading & Writing";

export function MistakesView({accountId,data,focusPractice,openTutor,openAgentForMistake,openLessonForMistake,saveBookmark,tagMistake}:Props){
  const [view,setView]=useState<"review"|"mastery">("review");
  const [section,setSection]=useState<MistakeSectionFilter>("all");
  const [source,setSource]=useState<MistakeSourceFilter>("all");
  const [kind,setKind]=useState<ReviewFilter>("all");
  const [category,setCategory]=useState("all");
  const [query,setQuery]=useState("");
  const [page,setPage]=useState(1);
  const [expanded,setExpanded]=useState<string|null>(null);
  const [recoveryFilter,setRecoveryFilter]=useState<"all"|"open"|"verified">("all");
  const entriesToReview=useMemo(()=>completedMistakes(data,true),[data.practices,data.mockExams]);
  const summary=useMemo(()=>summarizeCompletedMistakes(entriesToReview),[entriesToReview]);
  const access=useLearningFeature(accountId,"mastery.recovery");
  const skills=useMemo(()=>analyzeSkillMastery(
    completedLearningSessions(data).flatMap(item=>item.review),
  ),[data.practices,data.mockExams]);
  const frequency=useMemo(()=>{
    const counts=new Map<string,number>();
    for(const {review} of entriesToReview)counts.set(review.category,(counts.get(review.category)??0)+1);
    return counts;
  },[entriesToReview]);
  if(accountId && !access.result) return access.status;
  const cycles=access.result?.cycles ?? masteryRecoveryCycles(data);
  const queue=smartRevision(data,cycles);
  const topics=[...frequency.keys()].sort((a,b)=>(frequency.get(b)??0)-(frequency.get(a)??0)||a.localeCompare(b, "en-US"));
  const selectedCategory=topics.includes(category)?category:"all";
  const filtered=filterCompletedMistakes(entriesToReview,{kind,section,source,category:selectedCategory,query});
  const {entries,page:currentPage,pageCount}=paginateCompletedMistakes(filtered,page,1);
  const entry=entries[0];
  const review=entry?.review;
  const cause=review ? data.mistakeReasons?.[review.id] ?? "unknown" : "unknown";
  const assistedOnly=review?.isCorrect && review.assisted && !review.guessed && !review.reviewRequested;
  const itemKey=entry?entry.session.source+":"+entry.session.id+":"+entry.review.id+":"+currentPage:"";
  const solutionOpen=expanded===itemKey;
  const saved=Boolean(review&&data.bookmarks?.some(item=>item.question.id===review.id));
  const currentCycle=review?cycles.find(cycle=>cycle.section===review.section&&cycle.category===review.category&&cycle.skill===reviewSkill(review)):undefined;
  const relatedLesson=review?CONCEPT_LESSONS.find(lesson=>lesson.category===review.category&&lesson.section===review.section&&(!reviewSkill(review)|| conceptLessonSkill(lesson)===reviewSkill(review))):undefined;
  const verified=cycles.filter(cycle=>cycle.status==="verified").length;
  const needsRecovery=cycles.length-verified;
  const visibleCycles=cycles.filter(cycle=>recoveryFilter==="all"||(recoveryFilter==="verified"?cycle.status==="verified":cycle.status!=="verified"));
  const hasFilters=kind!=="all"||section!=="all"||source!=="all"||selectedCategory!=="all"||query.trim()!=="";

  function resetPosition(){setPage(1);setExpanded(null);}
  function clearFilters(){setKind("all");setSection("all");setSource("all");setCategory("all");setQuery("");resetPosition();}
  function move(next:number){setPage(Math.min(pageCount,Math.max(1,next)));setExpanded(null);}
  function startTopic(topic:string,subject:"rw"|"math",fresh:boolean,skill?:string){
    focusPractice(topic,5,fresh,{section:subject,difficulty:"all",skill});
  }

  return <div className="mastery-workspace">
    <header className="mastery-workspace__header">
      <h2>Mistake-to-Mastery</h2>
      <p>Review missed, guessed, flagged and assisted answers. Saving a question alone never adds it here.</p>
    </header>
    <section className="mastery-workspace__metrics" aria-label="Mistake and recovery statistics">
      {[
        {label:"Answers to review",value:summary.totalQuestions,detail:summary.sessions+" completed sessions",Icon:ListChecks,tone:"blue"},
        {label:"Topics to recover",value:needsRecovery,detail:"Fresh-question practice needed",Icon:Target,tone:"amber"},
        {label:"Verified topics",value:verified,detail:"Improvement confirmed",Icon:CheckCircle2,tone:"teal"},
      ].map(({label,value,detail,Icon,tone})=><div key={label} className="card mastery-workspace__metric" data-tone={tone}>
        <span className="mastery-workspace__metric-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
        <div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
      </div>)}
    </section>
    <details className="card mastery-workspace__queue">
      <summary>Smart Revision Queue · {queue.filter(q=>q.ready).length} due</summary>
      {queue.length===0&&<p>Complete a practice set or exam to schedule your first review.</p>}
      {queue.map(q=><div key={q.id} className="mastery-workspace__revision">
        <div>
          <strong>{q.label}</strong>
          <span>{q.reason} · {q.ready?"Due now":new Date(q.due).toLocaleString("en-US")}</span>
          <p>{q.detail}</p>
        </div>
        {q.ready&&<button className="btn secondary small" type="button" onClick={()=>startTopic(q.domain,q.section,true,q.id)}>Practice {q.label}</button>}
      </div>)}
    </details>
    <div className="mastery-workspace__tabs" role="group" aria-label="Mistake-to-Mastery view">
      <button type="button" aria-pressed={view==="review"} onClick={()=>setView("review")}><BookOpenCheck size={18} aria-hidden="true"/> Review mistakes</button>
      <button type="button" aria-pressed={view==="mastery"} onClick={()=>setView("mastery")}><TrendingUp size={18} aria-hidden="true"/> Mastery & recovery</button>
    </div>
    {view==="review"?<section className="mastery-workspace__review" aria-label="Completed mistake review">
      {entriesToReview.length > 0 && <>
      <details className="card mastery-workspace__filters" open>
        <summary>Filter mistakes <ChevronDown size={17} aria-hidden="true"/></summary>
        <div className="mastery-workspace__filter-grid">
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-query">Search question</label>
            <div className="mastery-workspace__search"><Search size={17} aria-hidden="true"/><input id="mastery-query" type="search" value={query} placeholder="Words from the question" onChange={event=>{setQuery(event.target.value);resetPosition();}}/>
              {query&&<button type="button" aria-label="Clear question search" onClick={()=>{setQuery("");resetPosition();}}><X size={16} aria-hidden="true"/></button>}
            </div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-section">SAT section</label>
            <div className="mastery-workspace__select"><select id="mastery-section" value={section} onChange={event=>{setSection(event.target.value as MistakeSectionFilter);resetPosition();}}>
              <option value="all">All sections</option><option value="rw">Reading & Writing</option><option value="math">Math</option>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-source">Source</label>
            <div className="mastery-workspace__select"><select id="mastery-source" value={source} onChange={event=>{setSource(event.target.value as MistakeSourceFilter);resetPosition();}}>
              <option value="all">All completed work</option><option value="sat-exam">Completed SAT exams</option><option value="practice">Practice sessions</option>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-topic">Topic</label>
            <div className="mastery-workspace__select"><select id="mastery-topic" value={selectedCategory} onChange={event=>{setCategory(event.target.value);resetPosition();}}>
              <option value="all">All topics</option>{topics.map(topic=><option key={topic} value={topic}>{topic} ({frequency.get(topic)})</option>)}
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
          <div className="mastery-workspace__field">
            <label htmlFor="mastery-type">Review type</label>
            <div className="mastery-workspace__select"><select id="mastery-type" value={kind} onChange={event=>{setKind(event.target.value as ReviewFilter);resetPosition();}}>
              <option value="all">All answers to review</option>
              <option value="incorrect">Incorrect or skipped</option>
              <option value="guessed">Guesses</option>
              <option value="requested">Review requests</option>
              <option value="assisted">Assisted answers</option>
            </select><ChevronDown size={15} aria-hidden="true"/></div>
          </div>
        </div>
      </details>
      <div className="mastery-workspace__review-toolbar">
        <div><strong role="status" aria-live="polite">{filtered.length?`${review?.isCorrect?"Review":"Mistake"} ${currentPage} of ${filtered.length}`:"No matching mistakes"}</strong>
          <span>{summary.examMistakes} SAT exam · {summary.practiceMistakes} practice</span></div>
        {hasFilters&&filtered.length>0&&<button type="button" className="btn ghost small" onClick={clearFilters}><RotateCcw size={15} aria-hidden="true"/> Clear filters</button>}
      </div>
      </>}
      {entry&&review?<div className="mastery-workspace__review-layout">
        <article key={itemKey} className="card mastery-question" aria-labelledby="mastery-question-heading">
          <header className="mastery-question__header">
            <span className="mastery-question__number">{String(currentPage).padStart(2,"0")}</span>
            <div className="mastery-question__metadata"><strong>{review.category}</strong>
              <span>{sectionName(review.section)} · {entry.session.source==="sat-exam"?"Completed SAT exam":review.answerType==="numeric"?"Numeric-entry practice":"Practice session"} · {fmtDate(entry.session.date)}</span>
            </div>
            <button type="button" className="mastery-question__bookmark" aria-pressed={saved} aria-label={saved?"Remove saved question":"Save question"} onClick={()=>saveBookmark(review)} title={saved?"Remove saved question":"Save question"}><Bookmark size={20} fill={saved?"currentColor":"none"} aria-hidden="true"/></button>
          </header>
          <div className={`mastery-question__body${review.passage?.trim()?" has-passage":""}`}>
            {review.passage?.trim()&&<div className="mastery-question__passage" aria-label="Question passage" style={{whiteSpace:"pre-wrap"}}>{review.passage}</div>}
            <div className="mastery-question__content">
              <div className="mastery-question__labels">
                <span className="tag">{review.isCorrect ? "Correct" : review.answerType==="numeric" ? review.numericResponse?"Incorrect":"Skipped" : review.selected<0?"Skipped":"Incorrect"}</span>
                {review.guessed && <span className="tag">Marked as a guess</span>}
                {review.reviewRequested && <span className="tag">Review requested</span>}
                {review.assisted && <span className="tag">Assisted</span>}
                {saved && <span className="tag">Bookmarked</span>}
              </div>
              <h3 id="mastery-question-heading">{review.prompt}</h3>
              {review.answerType==="numeric"?<div className="mastery-question__numeric">
                <div data-result={review.isCorrect?"correct":"wrong"}><span>{review.isCorrect?<Check size={16} aria-hidden="true"/>:<X size={16} aria-hidden="true"/>} Your answer</span><strong>{review.numericResponse||"Skipped"}</strong></div>
                <div data-result="correct"><span><CheckCircle2 size={16} aria-hidden="true"/> Correct answer</span><strong>{review.numericAnswer||"Unavailable"}</strong></div>
              </div>:<>
                {review.selected<0&&<p className="mastery-question__skipped"><Circle size={15} aria-hidden="true"/> You skipped this question.</p>}
                <ol className="mastery-question__options" aria-label="Answer choices">
                  {review.options.map((option,index)=>{
                    const correct=index===review.correct, chosen=index===review.selected;
                    return <li key={index} data-result={correct?"correct":chosen?"wrong":"neutral"}>
                      <span className="mastery-question__letter">{String.fromCharCode(65+index)}</span>
                      <span className="mastery-question__option-text">{option}</span>
                      {correct?<span className="mastery-question__option-status"><CheckCircle2 size={16} aria-hidden="true"/> {chosen?"Your answer · Correct":"Correct answer"}</span>:chosen?<span className="mastery-question__option-status"><X size={16} aria-hidden="true"/> Your answer</span>:null}
                    </li>;
                  })}
                </ol>
              </>}
            </div>
          </div>
          {solutionOpen&&<section id="mastery-explanation" className="mastery-question__solution" aria-label="Mistake explanation">
            <h4><Lightbulb size={19} aria-hidden="true"/> Solution & explanation</h4>
            <p>{review.explanation||"No saved explanation is available for this question."}</p>
            {relatedLesson&&<><h4>Rule to remember</h4><p>{relatedLesson.rule}</p></>}
            {review.assisted&&<p>Help was used. To show independent progress, answer a new question without assistance.</p>}
          </section>}
          <div className="mastery-question__footer">
            <button type="button" className="btn ghost" disabled={currentPage===1} onClick={()=>move(currentPage-1)}><ChevronLeft size={17} aria-hidden="true"/> Previous</button>
            <button type="button" className="btn secondary mastery-question__explain" aria-expanded={solutionOpen} aria-controls={solutionOpen?"mastery-explanation":undefined} onClick={()=>setExpanded(solutionOpen?null:itemKey)}>
              {solutionOpen?<EyeOff size={17} aria-hidden="true"/>:<Eye size={17} aria-hidden="true"/>}{solutionOpen?"Hide explanation":review.isCorrect?"Explain this answer":"Explain this mistake"}
            </button>
            <button type="button" className="btn primary" disabled={currentPage===pageCount} onClick={()=>move(currentPage+1)}>Next mistake <ChevronRight size={17} aria-hidden="true"/></button>
          </div>
        </article>
        <aside className="mastery-workspace__aside">
          <section className="card mastery-workspace__reflection" aria-labelledby="mastery-reflection-title">
            <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><BrainCircuit size={21} aria-hidden="true"/></span><h3 id="mastery-reflection-title">{review.isCorrect?"What should I revisit?":"Why did I miss it?"}</h3></div>
            <p>Choose or change the cause for this question.</p>
            <div className="mastery-workspace__reason-options" role="group" aria-label={"Mistake cause for "+review.category}>
              {REASONS.map(reason=><button key={reason.id} type="button" aria-pressed={cause===reason.id} onClick={()=>tagMistake(review.id,reason.id as MistakeReason)}>
                <span className="mastery-workspace__reason-mark">{cause===reason.id&&<Check size={13} strokeWidth={2.7} aria-hidden="true"/>}</span><span>{reason.label}</span>
              </button>)}
            </div>
            <p aria-live="polite">{suggestedCorrection[cause]}</p>
          </section>
          <section className="card mastery-workspace__next" aria-labelledby="mastery-next-title">
            <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><Target size={21} aria-hidden="true"/></span><h3 id="mastery-next-title">Recover this topic</h3></div>
            {reviewSkill(review)&&<p>{skillLabel(reviewSkill(review))}</p>}
            {currentCycle&&<div className="mastery-workspace__mini-progress">
              <div><strong>{Math.min(currentCycle.newCorrect,currentCycle.required)}/{currentCycle.required}</strong><span>{currentCycle.status==="verified"?"Improvement verified":"New correct answers"}</span></div>
              <progress max={currentCycle.required} value={Math.min(currentCycle.required,currentCycle.newCorrect)} aria-label={review.category+" recovery progress"}/>
            </div>}
            {currentCycle?.status==="building" && currentCycle.checkAfter && currentCycle.newCorrect>=currentCycle.required && Date.parse(currentCycle.checkAfter)>Date.now()
              ? <p>Independent check opens {new Date(currentCycle.checkAfter).toLocaleString("en-US")}.</p>
              : <button type="button" className="btn primary" onClick={()=>startTopic(review.category,review.section,currentCycle?.status!=="verified",reviewSkill(review))}>{currentCycle?.status==="verified"?"Maintain this topic":assistedOnly&&!currentCycle?"Try without help":"Start fresh-question recovery"} <ArrowRight size={16} aria-hidden="true"/></button>}
            {relatedLesson&&<button type="button" className="btn secondary" onClick={()=>openLessonForMistake(relatedLesson.id)}><BookOpenCheck size={16} aria-hidden="true"/> Study lesson: {relatedLesson.title}</button>}
            <button type="button" className="btn ghost" onClick={()=>openTutor("study",review.id)}><MessageCircle size={16} aria-hidden="true"/> Ask the SAT Study Tutor</button>
            <button type="button" className="btn ghost" aria-label={"Investigate this completed mistake with AI for "+review.category} onClick={()=>openAgentForMistake(review.id)}><BrainCircuit size={16} aria-hidden="true"/> Investigate with AI Agent</button>
          </section>
        </aside>
      </div>:<div className="card mastery-workspace__empty">
        <span className="mastery-workspace__empty-icon">{entriesToReview.length===0?<CheckCircle2 size={32} aria-hidden="true"/>:<FileQuestion size={32} aria-hidden="true"/>}</span>
        <h3>{entriesToReview.length===0?"No mistakes to review yet":"No mistakes match your filters"}</h3>
        <p>{entriesToReview.length===0?"Missed answers from completed practice and exams will appear here.":"Try a different topic, source, or search."}</p>
        <button type="button" className="btn primary" onClick={entriesToReview.length===0?()=>focusPractice("all"):clearFilters}>{entriesToReview.length===0?"Start practice":"Clear filters"} <ArrowRight size={16} aria-hidden="true"/></button>
      </div>}
    </section>:<div className="mastery-workspace__progress-view">
      <section className="card mastery-workspace__recovery" aria-label="Mistake-to-Mastery practice verification">
        <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><Target size={22} aria-hidden="true"/></span><div><h3>Verify your improvement</h3><p>After a mistake, guess or review request, answer five new questions in that exact skill correctly without help. Include a fresh answer in a separate session at least 48 hours after the first success.</p></div></div>
        <div className="mastery-workspace__recovery-filter" role="group" aria-label="Recovery status">
          {([{id:"all",label:"All topics"},{id:"open",label:"In recovery"},{id:"verified",label:"Verified"}] as const).map(item=><button key={item.id} type="button" aria-pressed={recoveryFilter===item.id} onClick={()=>setRecoveryFilter(item.id)}>{item.label}</button>)}
        </div>
        <div className="mastery-workspace__recovery-grid">
          {visibleCycles.map(cycle=><article className="mastery-topic" key={cycle.section+":"+(cycle.skill??cycle.category)} data-verified={cycle.status==="verified"}>
            <div className="mastery-topic__top"><span className="mastery-topic__icon">{cycle.status==="verified"?<CheckCircle2 size={21} aria-hidden="true"/>:<Target size={21} aria-hidden="true"/>}</span><span>{sectionName(cycle.section)}</span></div>
            <h4>{skillLabel(cycle.skill)??cycle.category}</h4>
            <div className="mastery-topic__status"><strong>{cycle.status==="verified"?"Improvement verified":cycle.status==="building"?"Building mastery":"Practice needed"}</strong><span>{Math.min(cycle.newCorrect,cycle.required)}/{cycle.required}</span></div>
            <div className="mastery-topic__segments" aria-hidden="true">{Array.from({length:cycle.required},(_,index)=><span key={index} data-done={index<cycle.newCorrect}/>)}</div>
            <progress className="mastery-workspace__sr-only" max={cycle.required} value={Math.min(cycle.newCorrect,cycle.required)} aria-label={cycle.category+" recovery progress"}/>
            {cycle.status==="building" && cycle.checkAfter && <p>Independent check from {new Date(cycle.checkAfter).toLocaleString("en-US")}</p>}
            <p>Last review trigger: {fmtDate(cycle.lastMistakeAt)} · {cycle.lastMistakeSource==="exam"?"SAT exam":"Practice"}</p>
            <button type="button" className="btn secondary"
              disabled={cycle.status==="building" && cycle.newCorrect>=cycle.required && !!cycle.checkAfter && Date.parse(cycle.checkAfter)>Date.now()}
              onClick={()=>startTopic(cycle.category,cycle.section,cycle.status!=="verified",cycle.skill)}>{cycle.status==="verified"?"Maintain this skill":"Start fresh-question recovery"} <ArrowRight size={16} aria-hidden="true"/></button>
          </article>)}
        </div>
        {visibleCycles.length===0&&<p className="mastery-workspace__empty-note">{cycles.length===0?"Recovery topics appear after your first completed mistake.":"No topics match this status."}</p>}
        <p className="mastery-workspace__fine-print">Repeated questions and correct exam answers do not count toward recovery. This is a learning guideline, not an official SAT score.</p>
      </section>
      <section className="card mastery-workspace__skills" aria-label="Skill mastery">
        <div className="mastery-workspace__card-heading"><span className="mastery-workspace__section-icon"><TrendingUp size={22} aria-hidden="true"/></span><div><h3>Topic proficiency</h3><p>Each question counts once. Proficiency requires eight distinct questions and 85% accuracy without help, guesses or review flags.</p></div></div>
        {skills.length>0?<div className="mastery-workspace__skill-grid">{skills.map(skill=><article className="mastery-skill" key={skill.section+":"+(skill.skill??skill.category)} data-mastery={skill.mastery}>
          <div className="mastery-skill__header"><div><span>{sectionName(skill.section)}</span><h4>{skillLabel(skill.skill)??skill.category}</h4></div><strong>{skill.accuracy}%</strong></div>
          <progress max={100} value={skill.accuracy} aria-label={skill.category+" accuracy"}/>
          <div className="mastery-skill__label"><span>{skill.correct}/{skill.attempted} correct</span><strong>{skill.mastery.replace("-"," ")}</strong></div>
          <p>{skill.nextAction}</p>
          <button type="button" className="btn ghost small" onClick={()=>startTopic(skill.category,skill.section,false,skill.skill)}>Practice this skill <ArrowRight size={15} aria-hidden="true"/></button>
        </article>)}</div>:<p className="mastery-workspace__empty-note">Complete a practice session to see topic proficiency.</p>}
      </section>
    </div>}
  </div>;
}
