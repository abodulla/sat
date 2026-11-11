"use client";
import { useEffect,useState } from "react";
import { BookOpenCheck,CheckCircle2,Clock3,RefreshCcw } from "lucide-react";
import type { ExtraExam,ExtraReview,ExtraSection } from "@/lib/domain/extra-exam-practice";
import type { ExtraAttemptSummary } from "@/lib/domain/extra-exam-history";
import type { ExtraExamProgress } from "@/lib/domain/extra-exam-insights";

type PublicQuestion={
  id:string;exam:ExtraExam;section:ExtraSection;skill:string;passage:string;
  prompt:string;options:readonly string[];
};
const SECTIONS:Record<ExtraExam,readonly ExtraSection[]>={
  "est-i":["literacy","math"],
  act:["english","math","reading","science"],
};
const LABELS:Record<ExtraSection,string>={
  literacy:"Literacy",math:"Math",english:"English",
  reading:"Reading",science:"Science (optional)",
};
const EXAM_LABELS:Record<ExtraExam,string>={"est-i":"EST I",act:"Enhanced ACT"};
export function ExtraExamPracticePanel({mode,initialExam="est-i",initialSection,lockedExam=false}:{mode:string;initialExam?:ExtraExam;initialSection?:ExtraSection;lockedExam?:boolean}) {
  const [exam,setExam]=useState<ExtraExam>(initialExam);
  const [section,setSection]=useState<ExtraSection>(
    initialSection&&SECTIONS[initialExam].includes(initialSection)
      ?initialSection:SECTIONS[initialExam][0]);
  const [questions,setQuestions]=useState<PublicQuestion[]>([]);
  const [answers,setAnswers]=useState<Record<string,number>>({});
  const [history,setHistory]=useState<ExtraAttemptSummary[]>([]);
  const [progress,setProgress]=useState<ExtraExamProgress|null>(null);
  const [reviewedAttempt,setReviewedAttempt]=useState<ExtraAttemptSummary|null>(null);
  const [loadingReview,setLoadingReview]=useState<string|null>(null);
  const [review,setReview]=useState<ExtraReview[]|null>(null);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [refresh,setRefresh]=useState(0);
  const [start,setStart]=useState(Date.now());
  useEffect(()=>{
    if(mode!=="cloud"){setLoading(false);return;}
    let active=true;const controller=new AbortController();
    setLoading(true);setError("");setReview(null);setReviewedAttempt(null);setAnswers({});setQuestions([]);setProgress(null);
    const url="/api/extra-exams?exam="+encodeURIComponent(exam)+
      "&section="+encodeURIComponent(section);
    void fetch(url,{cache:"no-store",signal:controller.signal,
      headers:{"X-SAT-Request":"1"}})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok)throw Error(data.error||"Practice unavailable.");
        return data as {questions:PublicQuestion[];recentAttempts:ExtraAttemptSummary[];progress:ExtraExamProgress};
      })
      .then(data=>{
        if(!active)return;
        if(!Array.isArray(data.questions) || data.questions.length===0)
          throw Error("No original questions available in this section.");
        setQuestions(data.questions);setHistory(data.recentAttempts??[]);
        setProgress(data.progress??null);
        setStart(Date.now());
      }).catch((err:unknown)=>{
        if(active)setError(err instanceof Error?err.message:"Practice unavailable.");
      }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;controller.abort();};
  },[mode,exam,section,refresh]);
  const selectExam=(next:ExtraExam)=>{
    setExam(next);setSection(SECTIONS[next][0]);
    setReview(null);setReviewedAttempt(null);setAnswers({});
  };
  async function submit(){
    if(busy||loading||review||questions.length===0)return;
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/extra-exams",{
        method:"POST",cache:"no-store",
        headers:{"Content-Type":"application/json","X-SAT-Request":"1"},
        body:JSON.stringify({
          exam,section,answers,
          seconds:Math.min(7200,Math.max(0,Math.floor((Date.now()-start)/1000))),
        }),
      });
      const result=await response.json() as {
        attempt?:ExtraAttemptSummary;review?:ExtraReview[];progress?:ExtraExamProgress;error?:string;
      };
      if(!response.ok||!result.attempt||!result.review)
        throw Error(result.error||"Your practice could not be saved.");
      setReview(result.review);
      setReviewedAttempt(result.attempt);
      setHistory(previous=>[result.attempt!,...previous].slice(0,10));
      if(result.progress)setProgress(result.progress);
    }catch(err){
      setError(err instanceof Error?err.message:"Practice could not be saved.");
    }finally{setBusy(false);}
  }
  async function openSavedReview(attempt:ExtraAttemptSummary){
    if(busy||loadingReview||!attempt.reviewAvailable)return;
    setLoadingReview(attempt.id);setError("");
    try{
      const response=await fetch("/api/extra-exams?attemptId="+encodeURIComponent(attempt.id),{
        cache:"no-store",headers:{"X-SAT-Request":"1"},
      });
      const payload=await response.json() as {
        attempt?:ExtraAttemptSummary;review?:ExtraReview[];error?:string;
      };
      if(!response.ok||!payload.attempt||!Array.isArray(payload.review))
        throw Error(payload.error||"The saved review could not be opened.");
      if(payload.attempt.id!==attempt.id)
        throw Error("The server returned an unexpected practice record.");
      setReviewedAttempt(payload.attempt);
      setReview(payload.review);
    }catch(err){
      setError(err instanceof Error?err.message:"The saved review could not be opened.");
    }finally{setLoadingReview(null);}
  }
  const complete=Object.keys(answers).length;
  if(mode!=="cloud")return <section className="card">
    <h3>EST I & ACT practice needs a student account</h3>
    <p className="muted">Sign in to access the original practice library and keep your saved attempt history private.</p>
  </section>;
  return <div style={{display:"grid",gap:18}}>
    <section className="card" style={{display:"grid",gap:14}}>
      <div className="card-title" style={{marginBottom:0}}>
        <div><h3><BookOpenCheck size={19}/> {lockedExam?EXAM_LABELS[exam]+" section drills":"EST I & ACT practice"}</h3>
          <p className="muted">Original, independently written mini-drills with server-side grading and private history.</p></div>
        <span className="tag lime">ORIGINAL PRACTICE</span>
      </div>
      {!lockedExam&&<div className="practice-options" role="group" aria-label="Choose an exam">
        {(["est-i","act"] as const).map(key=>
          <button key={key} type="button" disabled={busy}
            aria-pressed={exam===key}
            className={"filter-btn "+(exam===key?"selected":"")}
            onClick={()=>selectExam(key)}>{EXAM_LABELS[key]}</button>)}
      </div>}
      <div className="practice-options" role="group" aria-label="Choose a section">
        {SECTIONS[exam].map(key=>
          <button key={key} type="button" disabled={busy} aria-pressed={section===key}
            className={"filter-btn "+(section===key?"selected":"")}
            onClick={()=>{setSection(key);setReview(null);}}>
            {LABELS[key]}</button>)}
      </div>
      <p className="muted" style={{fontSize:12}}>
        {exam==="est-i"
          ?"EST I officially covers Literacy and Math; this is a short exercise, not an EST I exam simulation."
          :"The enhanced ACT includes English, Math and Reading, with optional Science. This is an unscaled short exercise."}
      </p>
    </section>
    {error&&<p className="notice" role="alert">{error}</p>}
    {loading?<p className="muted" role="status">Loading original questions…</p>:
      !error||questions.length>0 ? <>
      {review?<section className="card">
        <div className="card-title"><h3><CheckCircle2 size={19}/> {reviewedAttempt
          ? (EXAM_LABELS[reviewedAttempt.exam]+" · "+LABELS[reviewedAttempt.section]+" · saved review")
          : "Practice review"}</h3>
          <button type="button" className="btn ghost small" onClick={()=>setRefresh(n=>n+1)}>
            <RefreshCcw size={15}/> New practice</button></div>
        <p style={{fontSize:22,fontWeight:750}}>{review.filter(q=>q.isCorrect).length}/{review.length} correct</p>
        <p className="muted">This is practice accuracy, not an official {EXAM_LABELS[reviewedAttempt?.exam??exam]} scaled score.</p>
        {review.map((q,i)=><details className="review-item" key={q.id}>
          <summary>{q.isCorrect?"✓":"○"} Question {i+1} · {q.skill}</summary>
          {q.passage&&<p className="passage">{q.passage}</p>}
          <h4>{q.prompt}</h4>
          <p className="review-answer">Your answer: {q.selected<0?"Unanswered":q.options[q.selected]}</p>
          <p className="review-answer">Correct answer: {q.options[q.correct]}</p>
          <p className="explanation">{q.explanation}</p>
        </details>)}
      </section>:<section className="card" style={{display:"grid",gap:14}}>
        <div className="card-title" style={{marginBottom:0}}>
          <h3>{LABELS[section]} · {questions.length} questions</h3>
          <span className="tag"><Clock3 size={13}/> Untimed mini-drill</span>
        </div>
        <div className="progress-track"><div style={{width:(100*complete/Math.max(1,questions.length))+"%"}}/></div>
        <p className="muted">{complete}/{questions.length} answered. You can leave questions unanswered.</p>
        {questions.map((q,i)=><div key={q.id} className="exam-question" style={{borderTop:"1px solid var(--line)",paddingTop:20}}>
          <p className="muted">Question {i+1} · {q.skill}</p>
          {q.passage&&<p className="passage">{q.passage}</p>}
          <h3 className="question-title">{q.prompt}</h3>
          {q.options.map((option,idx)=><button type="button" key={idx}
            className={"option "+(answers[q.id]===idx?"selected":"")}
            disabled={busy} aria-pressed={answers[q.id]===idx}
            onClick={()=>setAnswers(old=>({...old,[q.id]:idx}))}>
              <span className="option-letter">{String.fromCharCode(65+idx)}</span>{option}
            </button>)}
        </div>)}
        <button type="button" className="btn primary" disabled={busy||questions.length===0}
          onClick={()=>void submit()}>
          <BookOpenCheck size={17}/>{busy?"Saving results…":"Submit answers & see explanations"}
        </button>
      </section>}
      <section className="card" aria-label={EXAM_LABELS[exam]+" practice progress"}>
        <div className="card-title">
          <div>
            <h3>My {EXAM_LABELS[exam]} section progress</h3>
            <p className="muted">
              {progress?.sessions??0} saved sessions in the recent history window.
              These are original mini-drills, not official exam score estimates.
            </p>
          </div>
        </div>
        <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(195px,1fr))"}}>
          {progress?.sections.map(stat=><div className="range-visual"
            key={stat.section} style={{display:"grid",alignItems:"stretch",gap:10,margin:0}}>
            <div>
              <h4>{LABELS[stat.section]}</h4>
              <strong style={{display:"block",fontSize:23}}>
                {stat.accuracy===null?"No data":stat.accuracy+"%"}
              </strong>
              <p className="muted" style={{fontSize:12}}>
                {stat.sessions===0
                  ?"Not attempted yet"
                  :stat.correct+"/"+stat.total+" correct across "+stat.sessions+
                    (stat.sessions===1?" attempt":" attempts")}
              </p>
            </div>
            <div className="progress-track"
              role="progressbar" aria-label={LABELS[stat.section]+" observed accuracy"}
              aria-valuenow={stat.accuracy??0} aria-valuemin={0} aria-valuemax={100}>
              <div style={{width:(stat.accuracy??0)+"%"}}/>
            </div>
            <button type="button" className="btn ghost small" disabled={busy}
              onClick={()=>{setSection(stat.section);setReview(null);setReviewedAttempt(null);}}>
              Practice {LABELS[stat.section]}
            </button>
          </div>)}
        </div>
        {!progress&&<p className="muted">Your saved progress is currently unavailable.</p>}
        <p className="muted" style={{fontSize:12,marginTop:14}}>
          Repeated attempts can include the same questions. Accuracy describes submitted answers only,
          not mastery or a predicted EST/ACT score.
        </p>
      </section>
      <section className="card">
        <h3>My saved {EXAM_LABELS[exam]} practice</h3>
        {!history.length?<p className="muted">Your completed mini-drills will appear here.</p>:
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>Date</th><th>Section</th><th>Accuracy</th><th>Review</th></tr></thead>
            <tbody>{history.map(item=><tr key={item.id}>
              <td>{new Date(item.date).toLocaleDateString()}</td>
              <td>{LABELS[item.section]}</td><td>{item.correct}/{item.total}</td>
              <td>{item.reviewAvailable
                ? <button type="button" className="btn ghost small"
                    disabled={Boolean(loadingReview)||busy}
                    onClick={()=>void openSavedReview(item)}>
                    {loadingReview===item.id?"Opening…":"Review answers"}
                  </button>
                : <span className="muted">Summary only</span>}
              </td>
            </tr>)}</tbody></table></div>}
      </section>
      </>:null}
  </div>;
}