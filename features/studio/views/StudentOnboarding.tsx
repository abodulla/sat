"use client";
import { BookOpen, Calculator, GraduationCap } from "lucide-react";
import type { ExamTrack } from "@/lib/roles";

const choices: {exam: ExamTrack; label: string; description: string}[] = [
  {exam:"sat",label:"Digital SAT",description:"Reading & Writing, Math, adaptive practice and score history."},
  {exam:"est-i",label:"EST I",description:"Literacy and Math lessons, original practice and timed sections."},
  {exam:"act",label:"Enhanced ACT",description:"English, Math, Reading and optional Science practice."},
];

/** A one-time onboarding gate for legacy students who have no primary track. */
export function StudentOnboarding({busy,onSelect}:{
  busy:boolean;
  onSelect:(exam:ExamTrack)=>void | Promise<void>;
}) {
  return <div className="auth-page" style={{minHeight:"100vh"}}>
    <section className="auth-form-side" style={{width:"100%",maxWidth:"none"}}>
      <div className="auth-card" style={{maxWidth:780,width:"min(95%,780px)"}}>
        <span className="tag lime"><GraduationCap size={15}/> STUDENT ONBOARDING</span>
        <h1 style={{fontSize:"clamp(28px,4vw,40px)",marginTop:16}}>Choose your exam workspace</h1>
        <p className="muted">
          Your existing account, scores and classroom records are safe.
          Each exam has its own study flow, history and tools. You can switch later.
        </p>
        <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:12,marginTop:22}}>
          {choices.map(item=><button type="button" key={item.exam}
              className="card" disabled={busy} onClick={()=>void onSelect(item.exam)}
              style={{textAlign:"left",cursor:"pointer",display:"grid",gap:10}}>
              {item.exam==="sat"?<BookOpen size={22}/>:<Calculator size={22}/>}
              <strong style={{fontSize:18}}>{item.label}</strong>
              <span className="muted">{item.description}</span>
              <span className="tag">{busy?"Saving…":"Enter workspace"}</span>
            </button>)}
        </div>
        <p className="muted" style={{fontSize:12,marginTop:18}}>
          Only platform administrators can approve instructor and administrator accounts.
        </p>
      </div>
    </section>
  </div>;
}
