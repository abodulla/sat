"use client";
import { useEffect,useRef,useState } from "react";
import { CheckCircle2,ChevronLeft,ChevronRight,Clock3,RotateCcw } from "lucide-react";
import { ExtraExamPracticePanel } from "./ExtraExamPracticePanel";
import { EXAM_TRACK_BLUEPRINT } from "@/lib/domain/exam-track-metadata";
import type { ExamTrackSummary,SavedTrackResult,
  publicTrackSession } from "@/lib/domain/exam-tracks";
import type { ExtraExam,ExtraSection } from "@/lib/domain/extra-exam-practice";

type ActiveTrack=ReturnType<typeof publicTrackSession>;
type Tab="exam"|"drills";
const LABELS:{[K in ExtraExam]:string}={"est-i":"EST I",act:"Enhanced ACT"};
const formatSeconds=(n:number)=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");

async function callTrack<T>(url:string,body?:unknown):Promise<T>{
  const response=await fetch(url,{
    method:body===undefined?"GET":"POST",cache:"no-store",
    headers:{"X-SAT-Request":"1",...(body===undefined?{}:{"Content-Type":"application/json"})},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),
  });
  const data=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(data.error??"Exam service is unavailable.");
  return data;
}
export function ExamTrackPanel({
  exam,mode,initialSection,
  initialTab="exam",hideDrills=false,
}:{
  exam:ExtraExam;mode:string;initialSection?:ExtraSection;initialTab?:Tab;
  hideDrills?:boolean;
}) {
  const [tab,setTab]=useState<Tab>(initialTab);
  const [includeScience,setIncludeScience]=useState(false);
  const [active,setActive]=useState<ActiveTrack|null>(null);
  const [history,setHistory]=useState<ExamTrackSummary[]>([]);
  const [review,setReview]=useState<SavedTrackResult|null>(null);
  const [selected,setSelected]=useState(0);
  const [answers,setAnswers]=useState<Record<string,number>>({});
  const [now,setNow]=useState(Date.now());
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saveError,setSaveError]=useState("");
  const [pending,setPending]=useState(0);
  const [retry,setRetry]=useState({attempts:0,retryAt:0});
  const saveQueue=useRef<Promise<unknown>>(Promise.resolve());
  const answerDraft=useRef<Record<string,number>>({});
  const submitLock=useRef(false);
  const submittedKey=useRef("");

  useEffect(()=>{
    if(mode!=="cloud"){setLoading(false);return;}
    let live=true;
    void callTrack<{active:ActiveTrack|null;history:ExamTrackSummary[]}>(
      "/api/exam-tracks?exam="+encodeURIComponent(exam),
    ).then(result=>{
      if(!live)return;
      setActive(result.active);
      answerDraft.current={...(result.active?.active?.answers??{})};
      setAnswers(answerDraft.current);
      setHistory(result.history);
      setNow(Date.now());
    }).catch(reason=>{if(live)setError((reason as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[exam,mode]);
  useEffect(()=>{
    if(!active?.active)return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return()=>clearInterval(timer);
  },[active?.id,active?.sectionIndex]);

  const plan=active?.sections[active.sectionIndex];
  const remaining=active?.active&&plan
    ?Math.max(0,Math.ceil(
      (Date.parse(active.active.startedAt)+plan.minutes*60_000-now)/1000))
    :0;
  const questions=active?.active?.questions??[];
  const selectAnswer=(questionId:string,answer:number)=>{
    if(!active?.active||remaining===0||busy)return;
    const sessionId=active.id,sectionIndex=active.sectionIndex;
    answerDraft.current={...answerDraft.current,[questionId]:answer};
    setAnswers(answerDraft.current);
    setPending(count=>count+1);
    const promise=saveQueue.current.catch(()=>{}).then(()=>
      callTrack<{saved:{questionId:string;answer:number}}>(
        "/api/exam-tracks",{
          action:"save",exam,sessionId,sectionIndex,questionId,answer,
        }),
    );
    saveQueue.current=promise;
    void promise.then(()=>{
      setSaveError("");
    }).catch(reason=>{
      setSaveError((reason as Error).message+
        " Only answers confirmed on the server can count after the timer expires.");
    }).finally(()=>setPending(count=>Math.max(0,count-1)));
  };
  const start=async()=>{
    if(busy)return;
    setBusy(true);setError("");setReview(null);
    try {
      const result=await callTrack<{active:ActiveTrack}>(
        "/api/exam-tracks",{
          action:"start",exam,includeScience:exam==="act"&&includeScience,
        });
      setActive(result.active);
      answerDraft.current={...(result.active.active?.answers??{})};
      setAnswers(answerDraft.current);
      setSelected(0);setNow(Date.now());setRetry({attempts:0,retryAt:0});
      submittedKey.current="";
    }catch(reason){setError((reason as Error).message);}
    finally{setBusy(false);}
  };
  const submitSection=async(automatic=false)=>{
    if(!active?.active||submitLock.current)return;
    submitLock.current=true;setBusy(true);
    const sessionId=active.id,sectionIndex=active.sectionIndex;
    try {
      await saveQueue.current.catch(()=>{});
      const result=await callTrack<{
        active:ActiveTrack|null;result:SavedTrackResult|null;
      }>("/api/exam-tracks",{
        action:"submit",exam,sessionId,sectionIndex,
      });
      setActive(result.active);
      answerDraft.current={...(result.active?.active?.answers??{})};
      setAnswers(answerDraft.current);
      setSelected(0);setSaveError("");setError("");
      setRetry({attempts:0,retryAt:0});submittedKey.current="";
      setNow(Date.now());
      if(result.result){
        setReview(result.result);
        setHistory(old=>[result.result!.summary,...old.filter(x=>x.id!==result.result!.summary.id)].slice(0,10));
      }
    }catch(reason){
      const message=(reason as Error).message;
      setError(automatic?
        "Automatic section submission was interrupted. SAT Studio will retry using saved answers. "+message
        :message);
      if(automatic){
        submittedKey.current="";
        setRetry(old=>{
          const attempts=old.attempts+1;
          return {attempts,retryAt:Date.now()+Math.min(30_000,3000*2**Math.min(4,attempts-1))};
        });
      }
    }finally{submitLock.current=false;setBusy(false);}
  };
  useEffect(()=>{
    if(!active?.active||remaining!==0||busy||submitLock.current)return;
    const key=active.id+":"+active.sectionIndex;
    if(submittedKey.current===key)return;
    if(retry.retryAt>Date.now()){
      const timer=setTimeout(()=>setRetry(old=>({...old,retryAt:0})),
        retry.retryAt-Date.now());
      return()=>clearTimeout(timer);
    }
    submittedKey.current=key;
    void submitSection(true);
  },[active,remaining,busy,retry,submitSection]);
  const openReview=async(attemptId:string)=>{
    setBusy(true);setError("");
    try {
      const result=await callTrack<{result:SavedTrackResult}>(
        "/api/exam-tracks?exam="+exam+"&attemptId="+encodeURIComponent(attemptId),
      );
      setReview(result.result);
    }catch(reason){setError((reason as Error).message);}
    finally{setBusy(false);}
  };
  if(mode!=="cloud")return <section className="card">
    <h3>Sign in for your {LABELS[exam]} exam workspace</h3>
    <p className="muted">Saved timed exams and private results require a student or instructor account. Your existing SAT progress stays unchanged.</p>
  </section>;
  return <div style={{display:"grid",gap:18}}>
    <section className="card">
      <div className="card-title"><div>
        <h2>{LABELS[exam]} · Exam workspace</h2>
        <p className="muted">Dedicated timed sections, cloud autosave, pause-safe resume after reload, private results and review.</p>
      </div><span className="tag lime">{exam==="est-i"?"EST TRACK":"ACT TRACK"}</span></div>
      {!hideDrills&&<div className="practice-options" role="group" aria-label="Exam workspace mode">
        <button className={"filter-btn "+(tab==="exam"?"selected":"")}
          type="button" aria-pressed={tab==="exam"} onClick={()=>setTab("exam")}>
          Timed exam
        </button>
        <button className={"filter-btn "+(tab==="drills"?"selected":"")}
          type="button" aria-pressed={tab==="drills"} onClick={()=>setTab("drills")}>
          Section drills & older history
        </button>
      </div>}
      <p className="muted">These are short original-question simulations, not official full-length {LABELS[exam]} tests or calibrated scores. Time limits are scaled to the available questions; each official section has more questions.</p>
    </section>
    {tab==="drills"
      ?<ExtraExamPracticePanel key={exam} mode={mode} initialExam={exam}
        initialSection={initialSection} lockedExam/>
      :<>
        {error&&<p className="notice" role="alert">{error}</p>}
        {loading?<p className="muted" role="status">Loading your {LABELS[exam]} workspace…</p>
        :review?<section className="card">
          <div className="card-title"><h3>Completed {LABELS[exam]} exam review</h3>
            <button className="btn ghost small" onClick={()=>setReview(null)}>Back to exam workspace</button></div>
          <p><strong>{review.summary.correct}/{review.summary.total} correct</strong></p>
          <p className="muted">Raw practice accuracy only, not an official EST or ACT score.</p>
          {review.reviews.map(section=><div key={section.section}>
            <h3 style={{marginTop:20}}>{section.section.toUpperCase()}</h3>
            {section.items.map((q,index)=><details className="review-item" key={q.id}>
              <summary>{q.isCorrect?"✓":"○"} Question {index+1} · {q.skill}</summary>
              {q.passage&&<p className="passage">{q.passage}</p>}
              <h4>{q.prompt}</h4>
              <p>Your answer: {q.selected<0?"Unanswered":q.options[q.selected]}</p>
              <p>Correct: {q.options[q.correct]}</p>
              <p className="muted">{q.explanation}</p>
            </details>)}
          </div>)}
        </section>
        :active?.active?<section className="card" style={{display:"grid",gap:15}}>
          <div className="card-title">
            <div><h3>{plan?.label} · Section {active.sectionIndex+1}/{active.sections.length}</h3>
              <p className="muted">{questions.length} original questions · {plan?.minutes} minute scaled practice limit</p></div>
            <span className={"academy-clock "+(remaining<60?"danger":"")} role="timer">
              <Clock3 size={16}/> {formatSeconds(remaining)}
            </span>
          </div>
          <div className="progress-track"><div style={{width:(100*(active.sectionIndex)/active.sections.length)+"%"}}/></div>
          <p className="muted" role="status">{pending>0?"Saving answer…":saveError?"Cloud answer save needs attention":"Section choices saved to your private exam session"}</p>
          {saveError&&<p className="notice" role="alert">{saveError}</p>}
          <div className="practice-options" aria-label="Question navigation">
            {questions.map((question,index)=><button key={question.id}
              className={"filter-btn "+(selected===index?"selected":"")}
              onClick={()=>setSelected(index)}>
              {index+1}{answers[question.id]!==undefined?" ✓":""}
            </button>)}
          </div>
          {questions[selected]&&<div className="exam-question">
            <span className="tag">Question {selected+1} · {questions[selected].skill}</span>
            {questions[selected].passage&&<p className="passage">{questions[selected].passage}</p>}
            <h3 className="question-title">{questions[selected].prompt}</h3>
            {questions[selected].options.map((option,i)=><button key={i}
              type="button" aria-pressed={answers[questions[selected].id]===i}
              disabled={busy||remaining===0}
              className={"option "+(answers[questions[selected].id]===i?"selected":"")}
              onClick={()=>selectAnswer(questions[selected].id,i)}>
              <span className="option-letter">{String.fromCharCode(65+i)}</span>{option}
            </button>)}
            <div className="academy-row" style={{marginTop:14}}>
              <button className="btn ghost" disabled={selected===0}
                onClick={()=>setSelected(i=>Math.max(0,i-1))}><ChevronLeft size={16}/> Previous</button>
              <button className="btn ghost" disabled={selected===questions.length-1}
                onClick={()=>setSelected(i=>Math.min(questions.length-1,i+1))}>
                Next <ChevronRight size={16}/></button>
            </div>
          </div>}
          <p className="muted">Once you submit, the next section starts immediately. You cannot return to a finished section. If time expires, SAT Studio submits the server-saved answers automatically.</p>
          <button className="btn primary" disabled={busy||pending>0}
            onClick={()=>void submitSection()}>
            <CheckCircle2 size={16}/>{busy?"Submitting…":remaining===0?"Retry timed submission":"Submit section & continue"}
          </button>
        </section>
        :<section className="card" style={{display:"grid",gap:14}}>
          <h3>Start your {LABELS[exam]} timed practice</h3>
          {EXAM_TRACK_BLUEPRINT[exam].sections.map(section=>
            <div className="academy-row" key={section.key}>
              <strong>{section.label}</strong>
              <span className="muted">{section.minutes} min practice · {section.officialQuestions} official questions / {section.officialMinutes} min</span>
            </div>)}
          {exam==="act"&&<label className="academy-row">
            <input type="checkbox" checked={includeScience}
              onChange={e=>setIncludeScience(e.target.checked)}/>
            Include optional ACT Science section
          </label>}
          <p className="muted">Starts a new private practice session. Existing SAT attempts, EST/ACT drills, and their results are preserved.</p>
          <button className="btn primary" disabled={busy} onClick={()=>void start()}>
            <Clock3 size={16}/>{busy?"Starting…":"Start timed "+LABELS[exam]+" practice"}
          </button>
        </section>}
        <section className="card">
          <div className="card-title"><h3>My {LABELS[exam]} exam history</h3>
            <span className="tag">{history.length} saved</span></div>
          {!history.length?<p className="muted">Finished timed practice exams will appear here.</p>:
            <div className="academy-stack">{history.map(item=>
              <div className="academy-row" key={item.id}>
                <div><strong>{item.correct}/{item.total} correct</strong>
                  <p className="muted">{new Date(item.completedAt).toLocaleDateString()} · {item.sections.map(x=>x.section).join(" / ")}</p></div>
                <button className="btn ghost small" disabled={busy}
                  onClick={()=>void openReview(item.id)}>
                  <RotateCcw size={15}/> Review
                </button>
              </div>)}</div>}
        </section>
      </>}
  </div>;
}
