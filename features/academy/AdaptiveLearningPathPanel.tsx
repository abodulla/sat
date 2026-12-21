"use client";

import { useEffect, useState } from "react";
import { BrainCircuit, BookOpenCheck, RefreshCcw, Target } from "lucide-react";
import type { Data } from "@/lib/core";
import type {
  AdaptiveLearningPath, LearningPathStep,
} from "@/lib/domain/agent-learning-path";
import { skillLabel } from "@/lib/domain/review-skill";
import { validateAgentPracticeProposal } from "@/lib/domain/agent-practice";

const STAGES:Record<LearningPathStep["stage"],string>={
  "review-mistake":"Rebuild after a mistake",
  "build-confidence":"Build independent accuracy",
  "check-recovery":"Check recovered skill",
  "explore":"Gather baseline evidence",
  "maintain":"Maintain this skill",
};

export function AdaptiveLearningPathPanel({
  data,onFocus,canExplain,
}:{
  data:Data;
  canExplain:boolean;
  onFocus:(category:string,count?:number,freshOnly?:boolean,filters?:{section:"math"|"rw"; difficulty:"all";skill?:string})=>void;
}) {
  const [report,setReport]=useState<AdaptiveLearningPath|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [revision,refresh]=useState(0);

  // Recalculate when the learner records or replaces completed practice.
  // The server reads authoritative signed-in cloud data; never send grades
  // or arbitrary account IDs in the request.
  useEffect(()=>{
    let alive=true;
    const controller=new AbortController();
    setLoading(true);
    setError("");
    void fetch("/api/agent/path",{
      method:"GET",cache:"no-store",signal:controller.signal,
      headers:{"X-SAT-Request":"1"},
    }).then(async response=>{
      const value=await response.json() as {
        path?:AdaptiveLearningPath; error?:string;
      };
      if(!response.ok)throw Error(value.error??"Could not load learning path.");
      if(!value.path || !Array.isArray(value.path.steps))
        throw Error("Learning path response was incomplete.");
      return value.path;
    }).then(value=>{if(alive)setReport(value);})
      .catch(err=>{if(alive)setError(err instanceof Error?err.message:"Unable to load learning path.");})
      .finally(()=>{if(alive)setLoading(false);});
    return ()=>{alive=false;controller.abort();};
  },[revision,data.practices]);

  return <section className="card adaptive-learning-path" aria-labelledby="adaptive-path-title">
    <div className="interactive-agent-heading">
      <div>
        <h3 id="adaptive-path-title"><Target size={20}/> Your adaptive learning path</h3>
        <p className="muted">
          Your saved practice sets the order. You can check progress even when
          AI is unavailable. Coaching answers are scored separately.
        </p>
      </div>
      <button type="button" className="btn ghost small" disabled={loading}
        onClick={()=>refresh(current=>current+1)}>
        <RefreshCcw size={15}/> Refresh path
      </button>
    </div>
    {loading && <p className="muted" role="status">Checking your completed practice history…</p>}
    {error && !loading && <p className="notice" role="alert">{error}</p>}
    {report && !loading && !error && <>
      {report.needsBaseline && report.steps.length > 0 && <p className="notice" role="status">
        Start with any of these topics. Complete more practice to get a personalized ranking.
      </p>}
      <ol className="adaptive-learning-steps">
        {report.steps.map(step=><li key={step.skill ?? step.category} className="adaptive-learning-step">
          <div className="adaptive-learning-step-top">
            <span className="adaptive-learning-rank" aria-label={"Priority"+" "+step.rank}>
              {step.rank}
            </span>
            <div>
              <strong>{skillLabel(step.skill) ?? step.category}</strong>
              <p className="muted">
                {step.section==="rw"?"Reading & Writing":"Math"} · {STAGES[step.stage]}
              </p>
            </div>
          </div>
          <p className="adaptive-learning-reason">{step.explanation}</p>
          <div className="adaptive-learning-evidence">
            {step.evidence.observedAccuracy===null
              ? <span>No recorded original question attempts</span>
              : <>
                <span>{step.evidence.distinctCorrect}/{step.evidence.distinctAttempted} distinct correct ({step.evidence.observedAccuracy}%)</span>
                <span>{step.evidence.distinctWrong} distinct missed</span>
                {step.evidence.lastMissDate && <span>
                  {step.evidence.newCorrectSinceLastMiss}/{step.evidence.targetNewCorrect} new correct after last miss
                </span>}
              </>}
          </div>
          <p className="muted">{step.action}</p>
          {step.practice ? <button type="button" className="btn secondary small"
            onClick={()=>{
              const proposal=validateAgentPracticeProposal(step.practice);
              onFocus(proposal.category, proposal.count, true, {section:proposal.section,difficulty:"all",skill:proposal.skill});
            }}>
            <BookOpenCheck size={16}/> Set up five fresh questions
          </button> : <small className="muted">Fewer than five fresh questions are available. Try another topic or review your answers.</small>}
        </li>)}
      </ol>
      {(!report.needsBaseline || !report.steps.length) && (
        <p className="muted adaptive-learning-disclaimer">{report.explanation}</p>
      )}
      {canExplain && report.steps.length > 0 && (
        <div className="adaptive-learning-agent-note">
          <BrainCircuit size={17} aria-hidden="true"/>
          <span>Choose “Explain my adaptive learning path” to see why a topic comes first.</span>
        </div>
      )}
    </>}
  </section>;
}
