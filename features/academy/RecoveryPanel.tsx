"use client";
import { useMemo } from "react";
import type { Data } from "@/lib/core";
import { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";

export function RecoveryPanel({data,onFocus}:{data:Data;onFocus:(category:string)=>void}) {
  const cycles=useMemo(()=>masteryRecoveryCycles(data),[data.practices]);
  return <section className="card" aria-label="Mistake-to-Mastery practice verification" style={{marginBottom:18}}>
    <div className="card-title"><h3>Mistake-to-Mastery: verify your improvement</h3>
      <span className="tag lime">FRESH PRACTICE</span></div>
    <p className="muted">Review the explanation, practice different questions, and show five correct answers on distinct questions after your latest mistake. A later mistake restarts the check. This is a learning guideline, not an official SAT mastery score.</p>
    {cycles.length===0?<p className="muted">Your personal recovery plan appears after you review missed practice questions.</p>:
      <div className="academy-stack">{cycles.map(c=><div className="academy-topic" key={c.section+c.category}>
        <div className="academy-row"><strong>{c.category}</strong>
          <span className="tag">{c.status==="verified"?"Improvement verified":c.status==="building"?"Building mastery":"Practice needed"}</span>
        </div>
        <p className="muted">{c.newCorrect} of {c.required} distinct fresh answers correct since the latest mistake.</p>
        <progress max={c.required} value={Math.min(c.required,c.newCorrect)}
          aria-label={c.category+" recovery progress"} style={{width:"100%"}} />
        <p className="muted">{c.status==="verified"
          ?"Keep the skill strong with scheduled mixed review."
          :"Read the missed question explanation, then try a targeted question set."}</p>
        <button className="btn secondary small" type="button" onClick={()=>onFocus(c.category)}>
          {c.status==="verified"?"Maintain this skill":"Practice different questions"}
        </button>
      </div>)}</div>}
  </section>;
}
