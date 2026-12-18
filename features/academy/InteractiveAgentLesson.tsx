"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import {
  ArrowRight, BrainCircuit, BookOpen, CheckCircle2, XCircle,
} from "lucide-react";
import type { PublicQuestion } from "@/lib/questions";
import type { CoachFeedback } from "@/lib/domain/agent-lesson";

type LessonResponse = {
  sessionId:string;
  step:number;
  total:number;
  question:PublicQuestion;
  opening:string;
};
type AnswerResponse = {
  feedback:CoachFeedback;
  tutorMessage:string;
  nextQuestion:PublicQuestion|null;
  completed:boolean;
  answered:number;
  total:number;
  correctCount:number;
  followupRecorded?:boolean;
};

export function InteractiveAgentLesson({
  accountId,category,onClose,onComplete,
}:{
  accountId:string;
  category:string;
  onClose:()=>void;
  onComplete?:()=>void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [sessionId,setSessionId]=useState("");
  const [question,setQuestion]=useState<PublicQuestion|null>(null);
  const [step,setStep]=useState(0);
  const [total,setTotal]=useState(3);
  const [opening,setOpening]=useState("");
  const [selected,setSelected]=useState<number|null>(null);
  const [graded,setGraded]=useState<AnswerResponse|null>(null);
  const [correctCount,setCorrectCount]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  async function request(payload:Record<string,unknown>):Promise<unknown>{
    const response=await fetch("/api/agent/lesson",{
      method:"POST",cache:"no-store",
      headers:{
        "Content-Type":"application/json",
        "X-SAT-Request":"1",
        "X-SAT-Account":accountId,
      },
      body:JSON.stringify({...payload,requestId:crypto.randomUUID()}),
    });
    const result:unknown=await response.json();
    window.dispatchEvent(new Event("sat:study-usage"));
    if(!response.ok)
      throw Error((result as {error?:string}).error ||
        "The live AI teaching model is unavailable.");
    return result;
  }
  async function start() {
    if(busy||sessionId)return;
    setBusy(true);setError("");
    try{
      const result=await request({action:"start",category}) as LessonResponse;
      if(!result.question || !result.sessionId || typeof result.opening!=="string")
        throw Error("The teaching session response was incomplete.");
      setSessionId(result.sessionId);
      setQuestion(result.question);
      setStep(1);setTotal(result.total);setOpening(result.opening);
      setCorrectCount(0);setGraded(null);setSelected(null);
    }catch(e){
      setError(e instanceof Error?e.message:"Cannot start coaching.");
    }finally{setBusy(false);}
  }
  async function submit() {
    if(busy||!sessionId||!question||selected===null||graded)return;
    setBusy(true);setError("");
    try {
      const result=await request({
        action:"answer",sessionId,
        questionId:question.id,answerIndex:selected,
      }) as AnswerResponse;
      if(!result.feedback||typeof result.tutorMessage!=="string"||
          typeof result.completed!=="boolean")
        throw Error("The graded coaching response was incomplete.");
      setGraded(result);
      setCorrectCount(result.correctCount);
      if(result.completed&&result.followupRecorded)onComplete?.();
    }catch(e){
      setError(e instanceof Error?e.message:"Could not grade this coaching question.");
    }finally{setBusy(false);}
  }
  function continueLesson(){
    if(!graded?.nextQuestion||busy)return;
    setQuestion(graded.nextQuestion);
    setStep(graded.answered+1);
    setGraded(null);
    setSelected(null);
    setError("");
  }
  return (
    <section className="card interactive-agent-lesson"
      aria-labelledby="coach-title">
      <div className="interactive-agent-heading">
        <div>
          <h3 id="coach-title"><BrainCircuit size={20}/> {ui("Interactive AI teaching")}</h3>
          <p className="muted">{category} {ui("· Three original questions · Your answers are graded by SAT Studio, not guessed by the model.")}</p>
        </div>
        <button className="btn ghost small" type="button" disabled={busy}
          onClick={onClose}>{ui("Close lesson")}</button>
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      {!sessionId ? (
        <>
          <p>{ui("When AI coaching is available, you’ll get a short explanation and feedback after each question. This lesson leaves your practice history and mastery levels unchanged.")}</p>
          <button className="btn primary" type="button" disabled={busy}
            onClick={()=>void start()}>
            <BookOpen size={16}/>{busy?ui("Opening AI lesson…"):ui("Start my interactive lesson")}
          </button>
        </>
      ) : (
        <>
          <div className="interactive-agent-opening">
            <strong><BookOpen size={16}/> {ui("Your teaching strategy")}</strong>
            <p>{opening}</p>
          </div>
          {question && (
            <div className="interactive-agent-question">
              <div className="interactive-agent-meta">
                <span className="tag lime">{ui("Question")} {step} {ui("of")} {total}</span>
                <span className="muted">{question.difficulty}</span>
              </div>
              {question.passage && <div className="passage">{question.passage}</div>}
              <h4>{question.prompt}</h4>
              <div className="interactive-agent-options" role="group"
                aria-label={ui("Choose your answer")}>
                {question.options.map((option,index)=>(
                  <button key={index} type="button"
                    disabled={busy||Boolean(graded)}
                    aria-pressed={selected===index}
                    className={"option "+(selected===index?"selected":"")}
                    onClick={()=>setSelected(index)}>
                    <span className="option-letter">{String.fromCharCode(65+index)}</span>
                    <span>{option}</span>
                  </button>
                ))}
              </div>
              {!graded && <button className="btn primary"
                disabled={busy||selected===null} type="button"
                onClick={()=>void submit()}>
                {busy?ui("Checking your answer…"):ui("Check my answer")}
                <ArrowRight size={16}/>
              </button>}
            </div>
          )}
          {graded && (
            <div className="interactive-agent-feedback" role="status">
              <h4>{graded.feedback.isCorrect
                ? <><CheckCircle2 size={18}/> {ui("Correct for this question")}</>
                : <><XCircle size={18}/> {ui("Review this answer")}</>}</h4>
              <p><strong>{ui("Correct answer:")}</strong> {graded.feedback.correctOption}</p>
              <p><strong>{ui("Original explanation:")}</strong> {graded.feedback.explanation}</p>
              <div className="interactive-agent-coaching">
                <strong><BrainCircuit size={16}/> {ui("AI teaching feedback")}</strong>
                <p>{graded.tutorMessage}</p>
              </div>
              {graded.completed ? (
                <>
                  <p className="muted">
                    {ui("Lesson complete:")} {correctCount}/{total} {ui("answers correct.")}
                    {graded.followupRecorded===false && " A follow-up checkpoint could not be saved. Your grades remain unchanged."}
                    {ui("This is formative coaching only; your recorded SAT practice and verified mastery progress are unchanged.")}
                  </p>
                  <button className="btn primary" type="button" onClick={onClose}>
                    <CheckCircle2 size={16}/> {ui("Finish lesson")}
                  </button>
                </>
              ) : (
                <button className="btn primary" type="button"
                  onClick={continueLesson}>
                  {ui("Continue to next original question")} <ArrowRight size={16}/>
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
