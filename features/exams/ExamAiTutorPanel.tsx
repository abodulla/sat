"use client";
import { useEffect,useState } from "react";
import { BookOpen,BrainCircuit,MessageCircle,RefreshCcw } from "lucide-react";
import { lessonsForExam } from "@/lib/domain/exam-lessons";
import { EXTRA_LABELS,type ExtraExam,type ExtraSection } from "@/lib/domain/extra-exam-metadata";

export type ExamTutorFocus={
  source:"practice"|"timed";attemptId:string;questionId:string;
  section:ExtraSection;skill:string;version:number;
};
type TutorReply={answer:string;exam:ExtraExam;section:ExtraSection;skill:string;note:string};
const NAMES:{[K in ExtraExam]:string}={"est-i":"EST I",act:"ACT"};
export function ExamAiTutorPanel({
  exam,focus,onStudyLesson,
}:{exam:ExtraExam;focus:ExamTutorFocus|null;
  onStudyLesson:(section:ExtraSection,skill:string)=>void;
}) {
  const lessons=lessonsForExam(exam);
  const [mode,setMode]=useState<"lesson"|"review">(focus?"review":"lesson");
  const [lessonId,setLessonId]=useState(lessons[0]?.id??"");
  const [question,setQuestion]=useState("");
  const [reply,setReply]=useState<TutorReply|null>(null);
  const [error,setError]=useState("");
  const [status,setStatus]=useState<"loading"|"connected"|"missing">("loading");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let live=true;
    void fetch("/api/exam-tutor",{cache:"no-store",
      headers:{"X-SAT-Request":"1"}})
      .then(async response=>{
        if(!response.ok)throw Error("Tutor connection status unavailable.");
        const result=await response.json() as {modelConnected:boolean};
        if(live)setStatus(result.modelConnected?"connected":"missing");
      })
      .catch(()=>{if(live)setStatus("missing");});
    return()=>{live=false;};
  },[]);
  const lesson=lessons.find(item=>item.id===lessonId)??lessons[0];
  async function ask(){
    if(busy||status!=="connected"||(!lesson&&mode==="lesson")||
      (mode==="review"&&!focus))return;
    setBusy(true);setError("");setReply(null);
    try{
      const input=mode==="review"&&focus?{
        exam,mode,source:focus.source,attemptId:focus.attemptId,
        questionId:focus.questionId,question,
      }:{exam,mode:"lesson",lessonId:lesson?.id,question};
      const response=await fetch("/api/exam-tutor",{
        method:"POST",cache:"no-store",
        headers:{"Content-Type":"application/json","X-SAT-Request":"1"},
        body:JSON.stringify(input),
      });
      const data=await response.json() as TutorReply&{error?:string};
      if(!response.ok)throw Error(data.error??"Tutor unavailable.");
      if(data.exam!==exam||typeof data.answer!=="string")
        throw Error("The server returned a different exam's response.");
      setReply(data);
    }catch(err){setError(err instanceof Error?err.message:"Tutor unavailable.");}
    finally{setBusy(false);}
  }
  return <section className="card" style={{display:"grid",gap:15}}
    aria-label={NAMES[exam]+" AI tutor"}>
    <div className="card-title">
      <div><h3><BrainCircuit size={20}/> {NAMES[exam]} AI tutor</h3>
        <p className="muted">Personalized explanations based on your chosen skill or a verified completed attempt.</p>
      </div>
      <span className="tag">{status==="loading"?"Checking connection":
        status==="connected"?"AI connected":"Model unavailable"}</span>
    </div>
    <p className="muted" style={{fontSize:12}}>
      The AI model may make mistakes. For graded reviews, the app's saved answer and explanation remain authoritative.
      This is not an official exam grader or a prediction of your score.
    </p>
    <div className="practice-options" role="group" aria-label="AI tutor source">
      <button type="button" className={"filter-btn "+(mode==="lesson"?"selected":"")}
        aria-pressed={mode==="lesson"} onClick={()=>{
          setMode("lesson");setReply(null);setError("");
        }}>Explain a skill</button>
      {focus&&<button type="button" className={"filter-btn "+(mode==="review"?"selected":"")}
        aria-pressed={mode==="review"} onClick={()=>{
          setMode("review");setReply(null);setError("");
        }}>Explain my saved mistake</button>}
    </div>
    {mode==="lesson"?<label className="form-field">
      <span className="muted">Choose a {NAMES[exam]} skill</span>
      <select value={lessonId} onChange={e=>{
        setLessonId(e.target.value);setReply(null);
      }}>
        {lessons.map(item=><option key={item.id} value={item.id}>
          {EXTRA_LABELS[item.section]} · {item.title}
        </option>)}
      </select>
    </label>:<div className="range-visual">
      {focus?<><strong>{EXTRA_LABELS[focus.section]} · {focus.skill}</strong>
        <p className="muted">This question is rechecked against your own completed attempt on the server; current exam answers are never shared.</p>
      </>:<p className="muted">Open a completed review and choose “Ask AI about this mistake.”</p>}
    </div>}
    <label className="form-field">
      <span className="muted">Your question (optional)</span>
      <textarea value={question} maxLength={450} rows={3}
        placeholder="What rule should I use? Can you explain it with another example?"
        onChange={event=>setQuestion(event.target.value)}/>
    </label>
    {status==="missing"&&<p role="status" className="notice">
      A live AI model is not connected. Your original lessons and practice sections remain available without it.
    </p>}
    {error&&<p role="alert" className="notice">{error}</p>}
    <div className="practice-options">
      <button className="btn primary" type="button" disabled={busy||status!=="connected"}
        onClick={()=>void ask()}>
        <MessageCircle size={16}/> {busy?"Generating explanation…":"Ask AI tutor"}
      </button>
      {mode==="lesson"&&lesson&&<button className="btn ghost" type="button"
        onClick={()=>onStudyLesson(lesson.section,lesson.skill)}>
        <BookOpen size={16}/> Read original lesson
      </button>}
      {reply&&<button className="btn ghost small" type="button"
        onClick={()=>{setReply(null);setQuestion("");}}>
        <RefreshCcw size={14}/> Clear response
      </button>}
    </div>
    {reply&&<div className="range-visual" role="status" aria-label="AI tutor explanation"
      style={{display:"grid",gap:9}}>
      <h4>{EXTRA_LABELS[reply.section]} · {reply.skill}</h4>
      <p style={{whiteSpace:"pre-wrap"}}>{reply.answer}</p>
      <p className="muted" style={{fontSize:12}}>{reply.note}</p>
    </div>}
  </section>;
}
