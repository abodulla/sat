"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useEffect, useState } from "react";
import type { Data, ReviewItem } from "@/lib/core";

type Item = {id:string;category:string;prompt:string};
type Review = Item & {response:string;correct:number;isCorrect:boolean;explanation:string};
type Graded = {correct:number;total:number;review:Review[]};
type Props = {
  onChange:(update:(previous:Data)=>Data)=>void;
  onToast:(message:string,error?:boolean)=>void;
};

export function MathResponsePanel({onChange,onToast}:Props) {
  const { t: ui } = useInterfaceLanguage();
  const [questions,setQuestions] = useState<Item[]>([]);
  const [answers,setAnswers] = useState<Record<string,string>>({});
  const [result,setResult] = useState<Graded|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [startedAt,setStartedAt] = useState(Date.now());

  useEffect(()=>{
    const controller = new AbortController();
    void fetch("/api/exams/math-input",{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        if (!response.ok) throw Error("Numeric-entry practice could not load.");
        return response.json() as Promise<{questions:Item[]}>;
      })
      .then(data=>setQuestions(data.questions))
      .catch((e:unknown)=>{if(!controller.signal.aborted)setError(e instanceof Error ? e.message : "Unable to load questions.");});
    return ()=>controller.abort();
  },[]);

  async function submit() {
    if (busy || result || questions.length===0) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/exams/math-input",{
        method:"POST",
        headers:{"Content-Type":"application/json","X-SAT-Request":"1"},
        body:JSON.stringify({responses:questions.map(q=>({id:q.id,answer:answers[q.id]??""}))}),
      });
      const data = await response.json();
      if(!response.ok) throw Error(data.error??"The responses could not be graded.");
      const graded = data as Graded;
      setResult(graded);
      const stats:Record<string,{correct:number;total:number}> = {};
      for(const item of graded.review) {
        const category = item.category;
        const stat = stats[category]??{correct:0,total:0};
        stat.total++;
        if(item.isCorrect)stat.correct++;
        stats[category] = stat;
      }
      const recordedAt = new Date().toISOString();
      const id = crypto.randomUUID();
      const seconds = Math.max(0,Math.floor((Date.now()-startedAt)/1000));
      onChange(previous=>({
        ...previous,
        practices:[{
          id,date:recordedAt,section:"math",category:"all",
          correct:graded.correct,total:graded.total,seconds,
          categoryStats:stats,answers:{},
          questionIds:graded.review.map(item=>item.id),
          review:graded.review.map((item):ReviewItem=>({
            id:item.id,section:"math",category:item.category,passage:"",
            prompt:item.prompt,options:[],selected:-1,correct:-1,
            explanation:item.explanation,isCorrect:item.isCorrect,
            answerType:"numeric",numericResponse:item.response,
            numericAnswer:String(item.correct),
          })),
        },...previous.practices],
      }));
      onToast("Numeric-entry practice saved to your progress.");
    } catch(e) {
      setError(e instanceof Error?e.message:"Unable to grade.");
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setAnswers({});
    setResult(null);
    setStartedAt(Date.now());
    setError("");
  }

  return <section className="card exam-history" aria-label={ui("Math numeric entry practice")}>
    <div className="card-title">
      <h3>{ui("Math: student-produced responses")}</h3>
      <span className="tag lime">{ui("12 GRID-IN QUESTIONS")}</span>
    </div>
    <p className="muted">
      {ui("Type your own numeric answers, including fractions like 1/4. This untimed practice is graded on the server and tracked in your practice history. It is separate from the 98-question mock.")}
    </p>
    {error && <p className="notice" role="alert">{error}</p>}
    {!questions.length && !error && <p>{ui("Loading questions…")}</p>}
    {questions.map((question,index)=>{
      const review = result?.review.find(item=>item.id===question.id);
      return <div className="exam-module-description" key={question.id} style={{marginBottom:12}}>
        <strong>{index+1}. {question.prompt}</strong>
        <p className="muted">{question.category}</p>
        <label style={{display:"block",marginTop:10}}>
          <span className="muted">{ui("Your numeric answer")}</span>
          <input
            aria-label={`Answer to question ${index+1}`}
            className="input"
            style={{display:"block",width:"100%",maxWidth:250,marginTop:6}}
            value={answers[question.id]??""}
            onChange={e=>setAnswers(previous=>({...previous,[question.id]:e.target.value}))}
            disabled={!!result||busy}
            placeholder={ui("Number or fraction")}
            inputMode="decimal"
            maxLength={40}
          />
        </label>
        {review && <div style={{marginTop:12}}>
          <strong>{review.isCorrect?ui("Correct"):ui("Review")} {ui("· Correct answer:")} {review.correct}</strong>
          <p>{review.explanation}</p>
        </div>}
      </div>;
    })}
    {result && <p role="status" style={{marginBottom:12}}>
      <strong>{result.correct} / {result.total} {ui("correct")}</strong>{ui(". Review your answers above.")}
    </p>}
    {result
      ? <button className="btn secondary" onClick={restart}>{ui("Practice these questions again")}</button>
      : <button className="btn primary" disabled={busy||!questions.length}
          onClick={()=>void submit()}>{busy?ui("Grading…"):ui("Submit numeric responses")}</button>}
  </section>;
}
