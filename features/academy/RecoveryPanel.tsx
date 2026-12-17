"use client";
import {skillLabel} from "@/lib/domain/review-skill";
import { useMemo } from "react";
import type { Data } from "@/lib/core";
import { masteryRecoveryCycles } from "@/lib/domain/mastery-cycle";

export function RecoveryPanel({data,onFocus}:{data:Data;
  onFocus:(category:string,count?:number,freshOnly?:boolean,filters?:{section:"math"|"rw";difficulty:"all";skill?:string})=>void}) {
  const cycles=useMemo(()=>masteryRecoveryCycles(data),[data.practices,data.mockExams]);
  return <section className="card" aria-label="Mistake-to-Mastery practice verification" style={{marginBottom:18}}>
    <div className="card-title"><h3>Mistake-to-Mastery: verify your improvement</h3>
      <span className="tag lime">FRESH PRACTICE</span></div>
    <p className="muted">Completed SAT practice exams and regular practice both reveal mistakes. Review the explanation, then answer five new questions in the same skill correctly without help, including one in a later session at least 48 hours after the first success. Correct exam answers and repeated questions do not count as recovery. A later mistake or guess restarts the check. This is a learning guideline, not an official SAT score.</p>
    {cycles.length===0?<p className="muted">Your personal recovery plan appears after you review missed practice questions.</p>:
      <div className="academy-stack">{cycles.map(c=><div className="academy-topic" key={c.section+(c.skill??c.category)}>
        <div className="academy-row"><strong>{skillLabel(c.skill)??c.category}</strong>
          <span className="tag">{c.status==="verified"?"Improvement verified":c.status==="building"?"Building mastery":"Practice needed"}</span>
        </div>
        <p className="muted">
          {c.newCorrect} of {c.required} distinct new practice answers correct since the latest mistake
          {c.lastMistakeSource==="exam"?" in a completed SAT exam":" in practice"}.
        </p>
        <progress max={c.required} value={Math.min(c.required,c.newCorrect)}
          aria-label={c.category+" recovery progress"} style={{width:"100%"}} />
        <p className="muted">{c.status==="verified"
          ?"Keep the skill strong with scheduled mixed review."
          :"Read the missed question explanation, then try a targeted question set."}</p>
        <button className="btn secondary small" type="button"
          onClick={()=>c.status==="verified"
            ? onFocus(c.category)
            : onFocus(c.category,c.required,true,{section:c.section,difficulty:"all",skill:c.skill})}>
          {c.status==="verified"?"Maintain this skill":"Start fresh-question recovery"}
        </button>
      </div>)}</div>}
  </section>;
}
