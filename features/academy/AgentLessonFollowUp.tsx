"use client";

import { useEffect, useState } from "react";
import { BookOpenCheck, RefreshCcw } from "lucide-react";
import type { CoachFollowupReport } from "@/lib/domain/agent-followup";
import { validateAgentPracticeProposal, type AgentPracticeProposal } from "@/lib/domain/agent-practice";

export function AgentLessonFollowUp({
  refreshToken,onFocus,
}:{
  refreshToken:number;
  onFocus:(category:string,count?:number,freshOnly?:boolean,filters?:Pick<AgentPracticeProposal,"section"|"difficulty"|"skill">)=>void;
}) {
  const [report,setReport]=useState<CoachFollowupReport|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [requestId,refresh]=useState(0);

  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    setLoading(true);
    setError("");
    void fetch("/api/agent/lesson/followup",{
      method:"GET",cache:"no-store",signal:controller.signal,
      headers:{"X-SAT-Request":"1"},
    }).then(async response=>{
      const payload=await response.json() as {
        report?:CoachFollowupReport|null;error?:string;
      };
      if(!response.ok)throw Error(payload.error??"Could not check practice.");
      return payload.report??null;
    }).then(value=>{
      if(active)setReport(value);
    }).catch(e=>{
      if(active)setError(e instanceof Error?e.message:"Could not check practice.");
    }).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;controller.abort();};
  },[refreshToken,requestId]);

  if(loading)return <p className="muted" role="status">
    Checking practice results since your last lesson…
  </p>;
  if(error)return <div className="notice" role="alert">{error}
    <button type="button" className="btn ghost small" onClick={()=>refresh(x=>x+1)}>
      Retry
    </button>
  </div>;
  if(!report)return null;
  const practice=report.independentPractice;
  const proposal=report.practiceProposal;
  return <section className="card interactive-agent-followup"
    aria-labelledby="followup-title">
    <div className="interactive-agent-heading">
      <div>
        <h3 id="followup-title"><BookOpenCheck size={19}/> After your AI lesson</h3>
        <p className="muted">{report.category} · {new Date(report.completedAt).toLocaleDateString("en-US")}</p>
      </div>
      <button className="btn ghost small" type="button"
        onClick={()=>refresh(x=>x+1)}>
        <RefreshCcw size={15}/> Recheck saved practice
      </button>
    </div>
    <div className="interactive-agent-followup-stats">
      <div>
        <span className="muted">AI coaching answers</span>
        <strong>{report.coaching.correct}/{report.coaching.total}</strong>
        <small>Not counted toward mastery</small>
      </div>
      <div>
        <span className="muted">Independent new questions</span>
        <strong>{practice.freshCorrect}/{practice.freshQuestions}</strong>
        <small>{practice.sessions} saved practice {practice.sessions === 1 ? "session" : "sessions"} · {practice.freshMistakes} missed</small>
      </div>
    </div>
    <p>{report.nextStep}</p>
    {report.recovery && <p className="muted">
      Skill recovery: <strong>{report.recovery.status}</strong>
      {" "}({report.recovery.distinctCorrect}/{report.recovery.required} distinct correct answers after the last recorded mistake). This status may include work completed before the AI lesson.
    </p>}
    {proposal && <button className="btn primary" type="button"
      onClick={()=>{
        const approved=validateAgentPracticeProposal(proposal);
        onFocus(approved.category,approved.count,true,{
          section:approved.section,difficulty:approved.difficulty,skill:approved.skill,
        });
      }}>
      Set up your next five questions
    </button>}
    {!proposal && <p className="muted">
      Fewer than five fresh questions are available. Try another topic or review your answers.
    </p>}
    <p className="muted interactive-agent-followup-note">{report.evidenceNote}</p>
  </section>;
}
