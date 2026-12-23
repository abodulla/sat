"use client";

import { ScheduleButton } from "./StudySchedule";
import { localDateKey, setTaskCompletion } from "@/lib/domain/study";
import { SaveToLibrary } from "@/features/library/SaveToLibrary";
import { ContextCard } from "./VocabularyPanel";
import { useContentExclusions } from "@/features/admin/useContentExclusions";
import { GeometryLab } from "./GeometryLab";
import { SkillWorkshops } from "./SkillWorkshops";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowLeft, ArrowRight, BookOpen, BookOpenCheck, Calculator, Check,
  CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Circle,
  FileQuestion, GraduationCap, Layers, Lightbulb, ListChecks, RotateCcw,
  Search, Target, X,
} from "lucide-react";
import {
  CONCEPT_LESSONS,
  conceptLessonSkill,
  gradeConceptLesson,
  updateConceptProgress,
  type ConceptLesson,
  type ConceptProgress,
  type LessonResume,
} from "@/lib/domain/concepts";
import type { PracticeSetup } from "@/features/studio/model";
import type { Data } from "@/lib/domain/types";

type Props = {
  cloudConflict?: string | null;
  accountId: string | null;
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onFocus: (category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
  askGeometry:(prompt:string)=>void;
  initialFocus?: {lessonId:string;version:number}|null;
};

type CompletionFilter = "all" | "unfinished" | "completed";
const SUBJECTS = [
  {id:"all",title:"All lessons",Icon:Layers},
  {id:"rw",title:"Reading & Writing",Icon:BookOpen},
  {id:"math",title:"Math",Icon:Calculator},
] as const;
const sectionName=(section:ConceptLesson["section"])=>section==="rw"?"Reading & Writing":"Math";

function LessonCheck({
  lesson,progress,onResult,resume,onResume,
}:{
  resume?: LessonResume; onResume:(state:LessonResume)=>void;
  lesson:ConceptLesson;progress?:ConceptProgress;onResult:(score:number)=>void;
}){
  const [answers,setAnswers]=useState<readonly [number,number]>(resume?.answers??[-1,-1]);
  const [graded,setGraded]=useState<ReturnType<typeof gradeConceptLesson>|null>(null);
  const [index,setIndex]=useState(resume?.index??0);
  function chooseQuestion(next:number){
    setIndex(next);
    if(!graded)onResume({lessonId:lesson.id,index:next,answers});
  }
  function chooseAnswer(choice:number){
    const next:LessonResume["answers"]=index===0?[choice,answers[1]]:[answers[0],choice];
    setAnswers(next);
    onResume({lessonId:lesson.id,index,answers:next});
  }
  const check=lesson.checks[index];
  const allAnswered=answers.every(answer=>answer>=0);
  const count=answers.filter(answer=>answer>=0).length;
  const submit=()=>{
    if(!allAnswered||graded)return;
    const result=gradeConceptLesson(lesson,answers);
    setGraded(result);
    onResult(result.score);
    setIndex(0);
  };
  function retry(){
    setAnswers([-1,-1]);
    setGraded(null);
    setIndex(0);
  }
  return <section className="concept-checks lesson-check" aria-label="Learning checks">
    <div className="lesson-check__head">
      <span className="lesson-reader__section-icon"><ListChecks size={22} strokeWidth={1.8} aria-hidden="true"/></span>
      <div><h3>Check your understanding</h3><p>Answer both correctly to complete the lesson.</p></div>
      <span className="lesson-check__count">{count}/{lesson.checks.length} answered</span>
    </div>
    {graded&&<div className="lesson-check__result" data-perfect={graded.score===2} role="status">
      <CheckCircle2 size={22} aria-hidden="true"/>
      <div><strong>{graded.score} / 2 correct</strong><p>{graded.score===2?"Lesson completed":"Review the explanations and try again."}</p></div>
      <button type="button" className="btn secondary small" onClick={retry}><RotateCcw size={15} aria-hidden="true"/> Try again</button>
    </div>}
    <div className="lesson-check__navigation" aria-label="Learning check questions">
      <span>Question {index+1} of {lesson.checks.length}</span>
      <div role="group" aria-label="Choose question">
        {lesson.checks.map((_,i)=><button type="button" key={i} aria-label={`Question ${i+1}`}
          aria-current={index===i?"step":undefined} data-answered={answers[i]>=0}
          data-result={graded?(graded.correct[i]?"correct":"incorrect"):undefined} onClick={()=>chooseQuestion(i)}>{i+1}{graded&&graded.correct[i]&&<Check size={12} aria-hidden="true"/>}</button>)}
      </div>
    </div>
    <fieldset key={index} className="concept-question">
      <legend><strong>{check.prompt}</strong></legend>
      <div className="concept-options" role="group" aria-label="Answer choices">
        {check.options.map((option,choice)=><button key={choice} type="button"
          className={`concept-option ${answers[index]===choice?"selected":""} ${graded&&check.correct===choice?"correct":""} ${graded&&answers[index]===choice&&!graded.correct[index]?"incorrect":""}`}
          aria-pressed={answers[index]===choice} disabled={Boolean(graded)}
          onClick={()=>chooseAnswer(choice)}>
          <span className="concept-letter">{String.fromCharCode(65+choice)}</span><span>{option}</span>
          {graded&&check.correct===choice&&<span className="lesson-check__correct"><CheckCircle2 size={16} aria-hidden="true"/> Correct</span>}
        </button>)}
      </div>
      {graded&&<div className={`concept-feedback ${graded.correct[index]?"success":"needs-review"}`} role="status">
        <strong>{graded.correct[index]?"Correct":"Review this rule"}</strong>
        <p>{check.explanation}</p>
      </div>}
    </fieldset>
    <div className="concept-check-actions">
      <button type="button" className="btn ghost" disabled={index===0} onClick={()=>chooseQuestion(index-1)}><ChevronLeft size={16} aria-hidden="true"/> Previous</button>
      {index<lesson.checks.length-1
        ?<button type="button" className="btn primary" disabled={!graded&&answers[index]<0} onClick={()=>chooseQuestion(index+1)}>Next question <ChevronRight size={16} aria-hidden="true"/></button>
        :!graded?<button type="button" className="btn primary" disabled={!allAnswered} onClick={submit}>Check answers <Check size={17} aria-hidden="true"/></button>
        :<button type="button" className="btn secondary" onClick={()=>setIndex(0)}>Review first question <ArrowRight size={16} aria-hidden="true"/></button>}
    </div>
    {progress&&!graded&&<p className="concept-history">Previous attempts: {progress.attempts} · Best score: {progress.bestScore}/2{progress.completedAt?" " + "· Completed":""}</p>}
  </section>;
}

export function ConceptLibraryPanel({cloudConflict,accountId,data,onChange,onToast,onFocus,initialFocus,askGeometry}:Props){
  const [section,setSection]=useState<"all"|"rw"|"math">("all");
  const [category,setCategory]=useState("all");
  const [status,setStatus]=useState<CompletionFilter>("all");
  const [query,setQuery]=useState("");
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const lessonHeading=useRef<HTMLHeadingElement>(null);
  const libraryHeading=useRef<HTMLHeadingElement>(null);
  const {blocked,loading,error,reload}=useContentExclusions();
  const lessons=useMemo(()=>CONCEPT_LESSONS.filter(lesson=>!blocked.has("lesson:"+lesson.id)),[blocked]);
  const active=lessons.find(lesson=>lesson.id===selectedId);
  const progress=data.conceptProgress??[];
  const progressMap=new Map(progress.map(record=>[record.lessonId,record]));
  const completed=new Set(lessons.filter(lesson=>progressMap.get(lesson.id)?.completedAt).map(lesson=>lesson.id));
  const completedCount=completed.size;
  const lessonCount=lessons.length;
  const percent=lessonCount?Math.round(completedCount*100/lessonCount):0;
  const inProgressCount=lessons.filter(lesson=>progressMap.has(lesson.id)&&!completed.has(lesson.id)).length;
  const categories=useMemo(()=>[...new Set(lessons.filter(lesson=>section==="all"||lesson.section===section).map(lesson=>lesson.category))],[section,lessons]);
  const term=query.trim().toLocaleLowerCase("en-US");
  const filtered=lessons.filter(lesson=>
    (section==="all"||lesson.section===section)&&
    (category==="all"||lesson.category===category)&&
    (status==="all"||(status==="completed"?completed.has(lesson.id):!completed.has(lesson.id)))&&
    (!term||[lesson.title,lesson.summary,lesson.category,lesson.rule].some(part=>part.toLocaleLowerCase("en-US").includes(term))));
  const groups=(["rw","math"] as const).map(id=>({
    id,title:sectionName(id),
    domains:categories.map(domain=>({domain,lessons:filtered.filter(lesson=>lesson.section===id&&lesson.category===domain)}))
      .filter(group=>group.lessons.length>0),
  })).filter(group=>group.domains.length>0);
  const suggested=lessons.find(lesson=>lesson.id===data.lessonResume?.lessonId)??[...progress].filter(record=>!record.completedAt)
    .sort((a,b)=>b.lastAttemptAt.localeCompare(a.lastAttemptAt))
    .map(record=>lessons.find(lesson=>lesson.id===record.lessonId))
    .find((lesson):lesson is ConceptLesson=>Boolean(lesson))??lessons.find(lesson=>!completed.has(lesson.id));
  const activeProgress=active?progressMap.get(active.id):undefined;
  // Include the active lesson even when completing it removes it from an unfinished filter.
  const readingSequence=lessons.filter(lesson=>
    (section==="all"||lesson.section===section)&&(category==="all"||lesson.category===category)&&
    (lesson.id===active?.id||filtered.includes(lesson)));
  const activeIndex=active?readingSequence.indexOf(active):-1;
  const previous=activeIndex>0?readingSequence[activeIndex-1]:undefined;
  const next=activeIndex>=0?readingSequence[activeIndex+1]:undefined;
  const hasFilters=section!=="all"||category!=="all"||status!=="all"||Boolean(term);

  useEffect(()=>{if(selectedId)lessonHeading.current?.focus();},[selectedId]);
  const focusId = initialFocus?.lessonId;
  useEffect(()=>{
    function followSource(){
      const source=location.hash.match(/^#lesson-([a-z0-9-]+)$/)?.[1];
      if(source&&CONCEPT_LESSONS.some(lesson=>lesson.id===source))setSelectedId(source);
    }
    followSource();
    window.addEventListener("hashchange",followSource);
    return ()=>window.removeEventListener("hashchange",followSource);
  },[]);
  useEffect(()=>{
    if(!focusId||loading||location.hash.startsWith("#lesson-"))return;
    const lesson=lessons.find(item=>item.id===focusId);
    if(!lesson)return;
    setSection(lesson.section);setCategory("all");setStatus("all");setQuery("");openLesson(lesson.id);
  },[focusId,initialFocus?.version,loading]);

  function clearFilters(){
    setSection("all");setCategory("all");setStatus("all");setQuery("");
  }
  function openLesson(lessonId:string){
    setSelectedId(lessonId);
    onChange(prev=>prev.lessonResume?.lessonId===lessonId ? prev : {
      ...prev,lessonResume:{lessonId,index:0,answers:[-1,-1]},
    });
  }
  function openSuggested(lesson:ConceptLesson){
    setSection(lesson.section);setCategory("all");setStatus("all");setQuery("");openLesson(lesson.id);
  }
  function backToLibrary(){
    if(location.hash.startsWith("#lesson-"))history.replaceState(history.state,"",location.pathname+location.search);
    setSelectedId(null);
    requestAnimationFrame(()=>libraryHeading.current?.focus());
  }
  function recordResult(lesson:ConceptLesson,score:number){
    const completed = new Date();
    onChange(previous=>({
      ...previous,lessonResume:undefined,
      conceptProgress:updateConceptProgress(previous.conceptProgress??[],lesson.id,score),
      tasks:score===2 ? previous.tasks.map(task=>
        !task.done && task.studyLink?.kind==="lesson" && task.studyLink.id===lesson.id
          ? setTaskCompletion(task,true,completed) : task) : previous.tasks,
    }));
    onToast(score===2?"Lesson completed. Account save pending.":"Result recorded. Account save pending. Review the explanations and retry.");
  }

  if(error)return <section className="card"><h2>SAT Concept Library</h2><p role="alert">{error}</p><button type="button" className="btn secondary" onClick={reload}>Retry</button></section>;
  if(loading)return <section className="card" aria-busy="true"><h2>SAT Concept Library</h2><p role="status">Loading available lessons…</p></section>;
  if(active)return <div className="concept-library student-lesson lesson-reader">
    <nav className="lesson-reader__breadcrumb" aria-label="Lesson location">
      <button type="button" className="btn ghost small student-back" onClick={backToLibrary}><ArrowLeft size={16} aria-hidden="true"/> Concept Library</button>
      <ChevronRight size={15} aria-hidden="true"/><span>{sectionName(active.section)}</span><ChevronRight size={15} aria-hidden="true"/><span aria-current="page">{active.category}</span>
    </nav>
    <header className="lesson-reader__header card" data-section={active.section}>
      <span className="lesson-reader__hero-icon">{active.section==="math"?<Calculator size={30} strokeWidth={1.8} aria-hidden="true"/>:<BookOpen size={30} strokeWidth={1.8} aria-hidden="true"/>}</span>
      <div><p className="lesson-reader__domain">{active.category}</p><h2 ref={lessonHeading} tabIndex={-1}>{active.title}</h2><p>{active.summary}</p></div>
      <span className="lesson-reader__status" data-completed={completed.has(active.id)}>
        {completed.has(active.id)?<CheckCircle2 size={17} aria-hidden="true"/>:<Circle size={16} aria-hidden="true"/>}{completed.has(active.id)?"Completed":activeProgress?"In progress":"Not started"}
      </span>
    </header>
    <div className="lesson-reader__layout">
      <div className="lesson-reader__main">
        <article className="card student-lesson-reading lesson-reader__reading" key={active.id}>
          <section id="lesson-rule" className="concept-rule lesson-reader__section">
            <div className="lesson-reader__section-heading"><span className="lesson-reader__section-icon"><BookOpenCheck size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3>How it works</h3></div>
            <p>{active.rule}</p>
          </section>
          <section id="lesson-example" className="concept-example lesson-reader__section">
            <div className="lesson-reader__section-heading"><span className="lesson-reader__section-icon"><Lightbulb size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3>Worked example</h3></div>
            <p>{active.example}</p>
            <SaveToLibrary key={active.id} accountId={accountId} title={active.title}
              source={"/?view=concepts#lesson-"+active.id} text={active.rule} example={active.example}
              category={active.category} skill={conceptLessonSkill(active)} />
          </section>
          {active.section==="rw"&&<ContextCard accountId={accountId} data={data} onChange={onChange} onToast={onToast} example={active.example} />}
          <section id="lesson-tips" className="concept-tips lesson-reader__section">
            <div className="lesson-reader__section-heading"><span className="lesson-reader__section-icon"><Target size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3>What to remember</h3></div>
            <ul>{active.tips.map(tip=><li key={tip}><Check size={16} aria-hidden="true"/><span>{tip}</span></li>)}</ul>
          </section>
        </article>
        <div id="lesson-check" className="card student-lesson-quiz lesson-reader__quiz">
          <LessonCheck key={active.id} lesson={active} progress={activeProgress}
            resume={data.lessonResume?.lessonId===active.id?data.lessonResume:undefined}
            onResume={lessonResume=>onChange(prev=>({...prev,lessonResume}))} onResult={score=>recordResult(active,score)}/>
        </div>
        <footer className="student-lesson-footer lesson-reader__footer">
          <button type="button" className="btn ghost" disabled={!previous} onClick={()=>previous&&openLesson(previous.id)}><ChevronLeft size={17} aria-hidden="true"/> Previous lesson</button>
          {next?<button type="button" className="btn primary" onClick={()=>openLesson(next.id)}>Next lesson <ArrowRight size={16} aria-hidden="true"/></button>:<button type="button" className="btn primary" onClick={backToLibrary}>Back to library <ArrowRight size={16} aria-hidden="true"/></button>}
        </footer>
      </div>
      <aside className="lesson-reader__aside">
        <section className="card lesson-reader__contents" aria-label="Lesson sections">
          <h3>In this lesson</h3>
          <ScheduleButton day={localDateKey()} lesson={active} data={data} onChange={onChange} onToast={onToast} locked={Boolean(cloudConflict)} />
          <a href="#lesson-rule"><BookOpenCheck size={17} aria-hidden="true"/> How it works</a>
          <a href="#lesson-example"><Lightbulb size={17} aria-hidden="true"/> Worked example</a>
          <a href="#lesson-tips"><Target size={17} aria-hidden="true"/> What to remember</a>
          <a href="#lesson-check"><ListChecks size={17} aria-hidden="true"/> Learning checks</a>
          <div className="lesson-reader__attempts"><span>Best score</span><strong>{activeProgress?activeProgress.bestScore+"/2":"—"}</strong><small>{activeProgress?activeProgress.attempts+" attempt"+(activeProgress.attempts===1?"":"s"):"No attempts yet"}</small></div>
        </section>
        <section className="card lesson-reader__practice">
          <span className="lesson-reader__section-icon"><Target size={22} aria-hidden="true"/></span>
          <h3>Apply this skill</h3>
          <p>Try up to five fresh questions on this skill.</p>
          <button type="button" className="btn secondary" onClick={()=>onFocus(active.category,5,true,{section:active.section,difficulty:"all",skill:conceptLessonSkill(active)})}>Practice this skill <ArrowRight size={16} aria-hidden="true"/></button>
        </section>
      </aside>
    </div>
  </div>;

  return <div className="concept-library student-concepts lesson-library">
    <header className="lesson-library__header">
      <h2 ref={libraryHeading} tabIndex={-1}>SAT Concept Library</h2>
      <p>Study a concept, work through an example, and check your understanding.</p>
    </header>
    <GeometryLab value={data.geometry} save={geometry=>onChange(prev=>({...prev,geometry}))}
      practice={skill=>onFocus("Geometry & Trigonometry",5,true,{section:"math",difficulty:"all",skill})}
      tutor={askGeometry}/>
    <SkillWorkshops onFocus={onFocus} blocked={blocked} resume={data.videoResume}
      onResume={videoResume=>onChange(prev=>({...prev,videoResume}))}/>
    {selectedId&&!active&&<p role="status">This lesson is unavailable. Choose a different lesson below.</p>}
    <section className="card lesson-library__progress" aria-label="Course progress">
      <div className="lesson-library__progress-main">
        <div className="lesson-library__progress-ring" role="img" aria-label={`${percent}% of lessons completed`} style={{"--sat-lesson-progress":percent+"%"} as CSSProperties}>
          <div><strong>{percent}%</strong><span>Complete</span></div>
        </div>
        <div className="lesson-library__progress-copy">
          <h3>Your learning progress</h3>
          <p><strong>{completedCount}</strong> of {lessonCount} lessons completed</p>
          <progress max={Math.max(1,lessonCount)} value={completedCount} aria-label="Lessons completed"/>
          <div className="lesson-library__progress-meta"><span><CheckCircle2 size={15} aria-hidden="true"/>{completedCount} completed</span><span><BookOpen size={15} aria-hidden="true"/>{inProgressCount} in progress</span></div>
        </div>
      </div>
      {suggested&&<div className="lesson-library__suggested">
        <div><span>{data.lessonResume?.lessonId===suggested.id||progressMap.has(suggested.id)?"RESUME LESSON":"UP NEXT"}</span><strong>{suggested.title}</strong><small>{sectionName(suggested.section)}</small></div>
        <button type="button" className="btn primary" onClick={()=>openSuggested(suggested)}>{data.lessonResume?.lessonId===suggested.id?"Resume lesson":progress.length?"Continue learning":"Start learning"} <ArrowRight size={16} aria-hidden="true"/></button>
      </div>}
      {lessonCount>0&&!suggested&&<div className="lesson-library__all-complete"><GraduationCap size={25} aria-hidden="true"/><strong>All lessons completed</strong></div>}
    </section>
    <div className="lesson-library__subjects" role="group" aria-label="Filter by subject">
      {SUBJECTS.map(({id,title,Icon})=>{
        const items=lessons.filter(lesson=>id==="all"||lesson.section===id);
        const done=items.filter(lesson=>completed.has(lesson.id)).length;
        return <div key={id} className="lesson-library__subject" data-subject={id} data-selected={section===id}>
          <span className="lesson-library__subject-icon"><Icon size={24} strokeWidth={1.8} aria-hidden="true"/></span>
          <span className="lesson-library__subject-copy"><strong><button type="button" className="lesson-library__open" aria-pressed={section===id} aria-describedby={"subject-count-"+id} onClick={()=>{setSection(id);setCategory("all");}}>{title}</button></strong><span id={"subject-count-"+id}>{done} / {items.length} complete</span><progress value={done} max={Math.max(1,items.length)} aria-label={title+" progress"}/></span>
          <span className="lesson-library__subject-selection" aria-hidden="true">{section===id&&<Check size={13} strokeWidth={2.7}/>}</span>
        </div>;
      })}
    </div>
    <section className="card lesson-library__filters" aria-label="Find a lesson">
      <div className="lesson-library__field">
        <label htmlFor="concept-library-search">Search lessons</label>
        <div className="lesson-library__search"><Search size={18} aria-hidden="true"/>
          <input id="concept-library-search" type="search" value={query} placeholder="Slope, commas, transitions…" onChange={event=>setQuery(event.target.value)}/>
          {query&&<button type="button" aria-label="Clear lesson search" onClick={()=>setQuery("")}><X size={16} aria-hidden="true"/></button>}
        </div>
      </div>
      <div className="lesson-library__field">
        <label htmlFor="concept-library-domain">Domain</label>
        <div className="lesson-library__select"><select id="concept-library-domain" value={category} onChange={event=>setCategory(event.target.value)}><option value="all">All domains</option>{categories.map(item=><option key={item} value={item}>{item}</option>)}</select><ChevronDown size={16} aria-hidden="true"/></div>
      </div>
      <div className="lesson-library__field">
        <label htmlFor="concept-library-status">Status</label>
        <div className="lesson-library__select"><select id="concept-library-status" value={status} onChange={event=>setStatus(event.target.value as CompletionFilter)}><option value="all">All statuses</option><option value="unfinished">Not completed</option><option value="completed">Completed</option></select><ChevronDown size={16} aria-hidden="true"/></div>
      </div>
      {hasFilters&&<button type="button" className="btn ghost small lesson-library__reset" onClick={clearFilters}><RotateCcw size={15} aria-hidden="true"/> Reset filters</button>}
    </section>
    <div className="lesson-library__results"><h3>Explore lessons</h3><span role="status">{filtered.length} {filtered.length===1?"lesson":"lessons"}</span></div>
    {groups.map(({id,title,domains})=><section key={id} className="lesson-library__section" aria-labelledby={`concept-section-${id}`} data-subject={id}>
      <h3 id={`concept-section-${id}`}>{id==="math"?<Calculator size={21} aria-hidden="true"/>:<BookOpen size={21} aria-hidden="true"/>}{title}</h3>
      <div className="lesson-library__units">
        {domains.map(({domain,lessons:matchingLessons})=>{
          const fullDomain=lessons.filter(lesson=>lesson.section===id&&lesson.category===domain);
          const done=fullDomain.filter(lesson=>completed.has(lesson.id)).length;
          return <article key={domain} className="card lesson-library__unit">
            <header><span className="lesson-library__unit-icon"><BookOpenCheck size={21} strokeWidth={1.8} aria-hidden="true"/></span><div><h4>{domain}</h4><p>{done} / {fullDomain.length} completed</p></div></header>
            <progress value={done} max={fullDomain.length} aria-label={domain+" progress"}/>
            <ul>{matchingLessons.map(lesson=>{
              const state=completed.has(lesson.id)?"completed":progressMap.has(lesson.id)?"started":"new";
              return <li key={lesson.id}><div className="lesson-library__lesson" data-state={state}>
                <span className="lesson-library__lesson-icon">{state==="completed"?<CheckCircle2 size={19} aria-hidden="true"/>:<BookOpen size={18} aria-hidden="true"/>}</span>
                <span className="lesson-library__lesson-copy"><strong><button type="button" className="lesson-library__open" aria-describedby={"lesson-description-"+lesson.id+" lesson-state-"+lesson.id} onClick={()=>openLesson(lesson.id)}>{lesson.title}</button></strong><small id={"lesson-description-"+lesson.id}>{lesson.summary}</small></span>
                <span id={"lesson-state-"+lesson.id} className="lesson-library__lesson-state">{state==="completed"?"Completed":state==="started"?"In progress":""}</span><ChevronRight size={16} aria-hidden="true"/>
              </div></li>;
            })}</ul>
          </article>;
        })}
      </div>
    </section>)}
    {!filtered.length&&<section className="card lesson-library__empty"><FileQuestion size={30} aria-hidden="true"/><h3>No lessons found</h3><p>Try another search or clear your filters.</p><button type="button" className="btn secondary" onClick={clearFilters}>Reset filters</button></section>}
  </div>;
}
