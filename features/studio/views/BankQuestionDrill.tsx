"use client";
import { CompareWithSolution } from "../ChoiceComparison";
import { AnnotateQuestion, SaveToLibrary } from "@/features/library/SaveToLibrary";
import { PracticeCalculator } from "@/features/academy/GraphPanel";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { ArrowRight, Bookmark, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock3, Eye, EyeOff, Flame, Lightbulb, ListChecks, X } from "lucide-react";
import { request } from "@/lib/client/api";
import type { PublicQuestion } from "@/lib/questions";
import type { ReviewItem } from "@/lib/core";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import type { PracticeSetup } from "@/features/studio/model";

type Solution = {correct:number;explanation:string};
type Attempt = {
  selected:number|null;
  solution:Solution;
  outcome:"correct"|"incorrect"|"revealed";
  seconds:number;
};
type Progress = {attempts:Record<string,Attempt>;streak:number;best:number;checked:number;correct:number};
const initialProgress:Progress={attempts:{},streak:0,best:0,checked:0,correct:0};
type Props = {
  quiet?:boolean;
  accountId:string|null;
  initialIndex:number; onPosition:(index:number,id:string,loaded:number)=>void;
  questions:PublicQuestion[];
  total:number;
  hasMore:boolean;
  loading:boolean;
  onLoadMore:()=>Promise<boolean>;
  savedQuestionIds:string[];
  onBookmark?:(review:ReviewItem)=>void;
  onFocusPractice:(category:string,count:number,freshOnly:boolean,filters:Pick<PracticeSetup,"section"|"difficulty"|"skill">)=>void;
};

function formatClock(seconds:number){
  return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
}

export function BankQuestionDrill({quiet,accountId,initialIndex,onPosition,questions,total,hasMore,loading,onLoadMore,savedQuestionIds,onBookmark,onFocusPractice}:Props){
  const [index,setIndex]=useState(()=>Math.min(initialIndex,questions.length-1));
  useEffect(()=>{if(questions[index])onPosition(index,questions[index].id,questions.length);},[index,onPosition,questions]);
  const [selections,setSelections]=useState<Record<string,number>>({});
  const [progress,setProgress]=useState<Progress>(initialProgress);
  const [solutionOpen,setSolutionOpen]=useState(true);
  const [pending,setPending]=useState(false);
  const [moving,setMoving]=useState(false);
  const [error,setError]=useState("");
  const [finished,setFinished]=useState(false);
  const [displayTime,setDisplayTime]=useState({id:"",seconds:0});
  const elapsedMs=useRef<Record<string,number>>({});
  const activeClock=useRef<{id:string;started:number}|null>(null);
  const actionLock=useRef(false);
  const questionHeading=useRef<HTMLHeadingElement>(null);
  const summaryHeading=useRef<HTMLHeadingElement>(null);
  const solutionHeading=useRef<HTMLHeadingElement>(null);
  const focusOnMove=useRef(false);
  const keyboardAnswerButton=useRef<HTMLButtonElement|null>(null);
  const q=questions[Math.min(index,questions.length-1)];
  const id=q?.id??"";
  const attempt=progress.attempts[id];
  const selected=attempt?attempt.selected:(selections[id]??null);
  const locked=Boolean(attempt);
  const busy=pending||moving||loading;
  const atEnd=index>=questions.length-1&&!hasMore;

  function elapsedFor(questionId:string){
    const clock=activeClock.current;
    return Math.max(0,Math.floor(((elapsedMs.current[questionId]??0)+
      (clock?.id===questionId?performance.now()-clock.started:0))/1000));
  }

  useEffect(()=>{
    if(!id||locked||pending||moving||finished)return;
    const clock={id,started:performance.now()};
    activeClock.current=clock;
    const elapsed=elapsedMs.current;
    const tick=()=>{
      const seconds=elapsedFor(id);
      setDisplayTime(previous=>previous.id===id&&previous.seconds===seconds?previous:{id,seconds});
    };
    tick();
    const interval=window.setInterval(tick,250);
    return ()=>{
      window.clearInterval(interval);
      elapsed[id]=(elapsed[id]??0)+Math.max(0,performance.now()-clock.started);
      if(activeClock.current===clock)activeClock.current=null;
    };
  },[id,locked,pending,moving,finished]);

  useEffect(()=>{
    setSolutionOpen(true);
    setError("");
  },[id]);

  useEffect(()=>{
    if(focusOnMove.current){
      focusOnMove.current=false;
      const heading=finished?summaryHeading.current:questionHeading.current;
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:"nearest"});
    }
  },[id,finished]);

  useEffect(()=>{
    const button=keyboardAnswerButton.current;
    if(pending||!button)return;
    keyboardAnswerButton.current=null;
    if(document.activeElement!==button&&document.activeElement!==document.body)return;
    if(attempt)solutionHeading.current?.focus();
    else button.focus();
  },[attempt,pending]);

  async function checkOrReveal(reveal:boolean,event:MouseEvent<HTMLButtonElement>){
    if(!q||locked||busy||actionLock.current||(!reveal&&selected===null))return;
    actionLock.current=true;
    keyboardAnswerButton.current=event.detail===0?event.currentTarget:null;
    const seconds=elapsedFor(id);
    const answer=reveal?null:selected;
    setPending(true);
    setError("");
    try{
      const solution=await request<Solution>(`/api/questions/${encodeURIComponent(id)}/explanation`,"GET",undefined,{timeoutMs:12000});
      if(!Number.isInteger(solution.correct)||solution.correct<0||solution.correct>=q.options.length||typeof solution.explanation!=="string"){
        throw Error("Invalid answer data.");
      }
      const outcome:Attempt["outcome"]=reveal?"revealed":answer===solution.correct?"correct":"incorrect";
      setProgress(previous=>{
        if(previous.attempts[id])return previous;
        const streak=outcome==="correct"?previous.streak+1:0;
        return {
          attempts:{...previous.attempts,[id]:{selected:answer,solution,outcome,seconds}},
          streak,best:Math.max(previous.best,streak),
          checked:previous.checked+(reveal?0:1),
          correct:previous.correct+(outcome==="correct"?1:0),
        };
      });
      setSolutionOpen(true);
    }catch{
      setError(reveal?"Couldn’t reveal the answer. Please try again.":"Couldn’t check this question. Your selection is still saved here. Please try again.");
    }finally{
      actionLock.current=false;
      setPending(false);
    }
  }

  function skipIfUnanswered(){
    if(!locked)setProgress(previous=>previous.streak===0?previous:{...previous,streak:0});
  }

  function previousQuestion(){
    if(busy||actionLock.current||index===0)return;
    focusOnMove.current=true;
    setIndex(previous=>previous-1);
  }

  async function nextQuestion(){
    if(busy||actionLock.current)return;
    if(atEnd){
      skipIfUnanswered();
      focusOnMove.current=true;
      setFinished(true);
      return;
    }
    if(index<questions.length-1){
      skipIfUnanswered();
      focusOnMove.current=true;
      setIndex(previous=>previous+1);
      return;
    }
    if(!hasMore)return;
    actionLock.current=true;
    setMoving(true);
    setError("");
    try{
      const loaded=await onLoadMore();
      if(loaded){
        skipIfUnanswered();
        focusOnMove.current=true;
        setIndex(previous=>previous+1);
      }else{
        setError("Couldn’t load the next question. Please try again.");
      }
    }finally{
      setMoving(false);
      actionLock.current=false;
    }
  }

  function handleBookmark(){
    if(!q||!onBookmark)return;
    const saved=savedQuestionIds.includes(id);
    if(!attempt&&!saved)return;
    // A bank bookmark is a reference, not a recorded practice attempt.
    onBookmark({
      id,prompt:q.prompt,passage:q.passage??"",options:q.options??[],
      selected:-1,correct:attempt?.solution.correct??-1,isCorrect:false,
      explanation:attempt?.solution.explanation??"",category:q.category,section:q.section,
    });
  }

  if(!q)return null;
  const isSaved=savedQuestionIds.includes(id);
  const difficulty=q.difficulty.toLowerCase();
  const skill=SAT_SKILLS.find(item=>item.id===q.skill)?.label;
  const seconds=attempt?.seconds??(displayTime.id===id?displayTime.seconds:Math.floor((elapsedMs.current[id]??0)/1000));
  const promptId=`bank-prompt-${id}`;
  const solutionId=`bank-solution-${id}`;
  const nextLabel=moving?"Loading next question…":atEnd?"Finish":locked?"Next question":"Skip question";

  if(finished)return <section className="card bank-drill-finished" aria-label="Question bank session summary">
    <span className="bank-drill-finished__icon"><CheckCircle2 size={30} aria-hidden="true"/></span>
    <h3 ref={summaryHeading} tabIndex={-1}>Set complete</h3>
    <div className="bank-drill-finished__stats">
      <div><strong>{progress.correct}/{progress.checked}</strong><span>Correct / checked</span></div>
      {!quiet && <div><strong>{progress.best}</strong><span>Best streak</span></div>}
      <div><strong>{Object.keys(progress.attempts).length}/{total}</strong><span>Reviewed</span></div>
    </div>
    <button type="button" className="btn secondary" onClick={()=>{focusOnMove.current=true;setIndex(0);setFinished(false);}}>Review questions <ArrowRight size={16} aria-hidden="true"/></button>
    <p>Results from this drill stay in the Question Bank session.</p>
  </section>;

  const source = "/?view=question-bank&" + new URLSearchParams({question:id,section:q.section,category:q.category});
  return <article data-question-id={id} className="card bank-question bank-question--paper bank-drill" data-subject={q.section} aria-labelledby={promptId}>
    <div className="bank-drill__top">
      <span className="bank-drill__position"><ListChecks size={17} aria-hidden="true"/><strong>Question {Math.min(index+1,questions.length)} <span>/ {total}</span></strong></span>
      <div className="bank-drill__metrics">
        <div className="bank-drill__metric bank-drill__timer" role="timer" aria-label="Question timer" data-running={!locked&&!pending&&!moving}>
          <Clock3 size={17} aria-hidden="true"/><span>{formatClock(seconds)}</span>
        </div>
        {!quiet && <div className="bank-drill__metric bank-drill__streak" role="status" aria-label="Correct answer streak" data-active={progress.streak>0} title="Consecutive correct checked answers. Incorrect answers, reveals, and skips reset the streak.">
          <Flame size={18} aria-hidden="true"/><strong>{progress.streak}</strong><span>streak</span>
        </div>}
        <div className="bank-drill__metric bank-drill__score" title="Correct checked answers in this session">
          <CheckCircle2 size={17} aria-hidden="true"/><span>{progress.correct}/{progress.checked}</span>
        </div>
      </div>
    </div>
    <div className="bank-drill__progress" role="progressbar" aria-label="Questions reviewed" aria-valuemin={0} aria-valuemax={Math.max(1,total)} aria-valuenow={Math.min(total,Object.keys(progress.attempts).length)}>
      <span style={{width:Math.min(100,100*Object.keys(progress.attempts).length/Math.max(1,total))+"%"}}/>
    </div>
    <header className="bank-question__header">
      <div className="bank-question__metadata">
        <span className="bank-question__number">{String(index+1).padStart(2,"0")}</span>
        <div className="bank-question__labels">
          <span className="bank-question__topic">{q.category}</span>
          {skill&&<span className="bank-question__skill">{skill}</span>}
        </div>
      </div>
      <div className="bank-question__header-actions">
        <span className="bank-question__difficulty" data-level={difficulty}>
          <span className="bank-question__difficulty-bars" aria-hidden="true"><i/><i/><i/></span>{q.difficulty}
        </span>
        {onBookmark&&<button type="button" className="bank-question__bookmark" aria-pressed={isSaved}
          aria-label={isSaved?"Remove saved question":"Save question"} disabled={busy||(!locked&&!isSaved)}
          onClick={handleBookmark} title={isSaved?"Remove from saved questions":locked?"Save question for review":"Check or reveal the answer before saving"}>
          <Bookmark size={19} fill={isSaved?"currentColor":"none"} aria-hidden="true"/>
        </button>}
      </div>
    </header>
    <div className={`bank-question__body${q.passage?" bank-question__body--passage":""}`}>
      {q.passage&&<section className="bank-question__passage" aria-label="Reading passage"><p>{q.passage}</p></section>}
      <div className="bank-question__answer">
        {q.section === "math" && <PracticeCalculator />}
        <h3 id={promptId} ref={questionHeading} tabIndex={-1} className="bank-question__prompt">{q.prompt}</h3>
        <ol className="bank-question__options" role="list" aria-label="Answer choices">
          {q.options.map((option,optIdx)=>{
            const correct=Boolean(attempt&&attempt.solution.correct===optIdx);
            const chosen=selected===optIdx;
            const incorrect=Boolean(attempt&&chosen&&!correct);
            return <li key={optIdx} className="bank-drill__option-item">
              <button type="button" className="bank-question__option bank-drill__option" aria-pressed={chosen}
                disabled={locked||busy} data-correct={correct} data-incorrect={incorrect}
                onClick={()=>setSelections(previous=>({...previous,[id]:optIdx}))}>
                <span className="bank-question__letter">{String.fromCharCode(65+optIdx)}</span>
                <span className="bank-question__option-text">{option}</span>
                {correct?<span className="bank-question__correct"><CheckCircle2 size={17} aria-hidden="true"/> Correct</span>:
                  incorrect?<span className="bank-drill__incorrect"><X size={17} aria-hidden="true"/> Incorrect</span>:
                  chosen?<Check size={17} className="bank-drill__selected-check" aria-hidden="true"/>:null}
              </button>
            </li>;
          })}
        </ol>
      </div>
    </div>
    {accountId && <div className="bank-drill__study-tools">
      <SaveToLibrary accountId={accountId} title={"Question "+id} source={source}
        text={q.prompt} skill={q.skill} category={q.category} label="Save question note"/>
      <AnnotateQuestion key={id} accountId={accountId} id={id} prompt={q.prompt} skill={q.skill} source={source}/>
    </div>}
    {attempt&&<div className="bank-drill__feedback" data-outcome={attempt.outcome} role="status">
      {attempt.outcome==="correct"?<CheckCircle2 size={20} aria-hidden="true"/>:attempt.outcome==="incorrect"?<X size={20} aria-hidden="true"/>:<Eye size={20} aria-hidden="true"/>}
      <strong>{attempt.outcome==="correct"?"Correct!":attempt.outcome==="incorrect"?"Incorrect answer":"Answer revealed"}</strong>
      <span>{attempt.outcome==="revealed"?(quiet?"Answer revealed":"No streak credit"):`Answered in ${formatClock(attempt.seconds)}`}</span>
    </div>}
    {attempt&&solutionOpen&&<section id={solutionId} className="bank-question__solution" aria-label="Solution and explanation">
      <div className="bank-question__solution-header">
        <h4 ref={solutionHeading} tabIndex={-1}><span className="bank-question__solution-icon"><Lightbulb size={19} strokeWidth={1.8} aria-hidden="true"/></span> Solution & Explanation</h4>
        <span className="bank-question__solution-answer"><CheckCircle2 size={15} aria-hidden="true"/><span>{`Answer ${String.fromCharCode(65+attempt.solution.correct)}`}</span></span>
      </div>
      <p>{attempt.solution.explanation}</p>
      <CompareWithSolution key={id} options={q.options} selected={attempt.selected??undefined} solution={attempt.solution}/>
    </section>}
    {error&&<p className="bank-question__error" role="alert">{error}</p>}
    <footer className="bank-question__footer bank-drill__footer">
      <div className="bank-drill__secondary-actions">
        <button type="button" className="btn ghost small" disabled={busy||index===0} onClick={previousQuestion}><ChevronLeft size={17} aria-hidden="true"/> Previous</button>
        {attempt?<button type="button" className="btn ghost small bank-question__reveal" aria-expanded={solutionOpen} aria-controls={solutionOpen?solutionId:undefined} onClick={()=>setSolutionOpen(value=>!value)}>
          {solutionOpen?<EyeOff size={16} aria-hidden="true"/>:<Eye size={16} aria-hidden="true"/>}{solutionOpen?"Hide explanation":"Show explanation"} <ChevronDown size={14} aria-hidden="true"/>
        </button>:<button type="button" className="btn ghost small bank-question__reveal" disabled={busy} onClick={event=>void checkOrReveal(true,event)}>
          <Eye size={17} aria-hidden="true"/> Reveal answer
        </button>}
      </div>
      <div className="bank-drill__primary-actions">
        <button type="button" className="btn ghost small bank-question__practice" onClick={()=>onFocusPractice(q.category,5,false,{
          section:q.section,skill:q.skill,difficulty:difficulty==="easy"||difficulty==="medium"||difficulty==="hard"?difficulty:"all",
        })} disabled={busy}>Practice skill <ArrowRight size={15} aria-hidden="true"/></button>
        {!locked&&<button type="button" className="btn primary" disabled={selected===null||busy} onClick={event=>void checkOrReveal(false,event)}>
          <Check size={18} aria-hidden="true"/>{pending?"Checking…":"Check answer"}
        </button>}
        <button type="button" className={`btn ${locked?"primary":"secondary"}`} disabled={busy} onClick={()=>void nextQuestion()}>
          {nextLabel}<ChevronRight size={17} aria-hidden="true"/>
        </button>
      </div>
    </footer>
  </article>;
}
