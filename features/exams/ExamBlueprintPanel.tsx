"use client";
import { useEffect, useState } from "react";
import type { ExamBlueprint } from "@/lib/domain/exam-blueprints";
type Coverage = {
  available: {rw:number;math:number};
  required: {rw:number;math:number};
  shortage: {rw:number;math:number};
  questionCountReady:boolean;totalQuestions:number;totalMinutes:number;
};
export function ExamBlueprintPanel() {
  const [plans,setPlans]=useState<(ExamBlueprint & {coverage:Coverage;availableInStudio:boolean})[]>([]);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    void fetch("/api/exams/blueprints",{signal:controller.signal})
      .then(async response=>{
        if(!response.ok) throw Error("Exam structure is temporarily unavailable.");
        return response.json() as Promise<{blueprints:(ExamBlueprint & {coverage:Coverage;availableInStudio:boolean})[]}>;
      })
      .then(result=>setPlans(result.blueprints))
      .catch((e:unknown)=>{
        if(!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not load exam structure.");
      });
    return ()=>controller.abort();
  },[]);
  return <section className="card" aria-label="SAT and EST exam blueprints">
    <div className="card-title"><h3>Full exam blueprints</h3><span className="tag">IN DEVELOPMENT</span></div>
    <p className="muted">These official test structures are provided for planning only. Full-length SAT and EST I simulations are not yet enabled. Original question coverage, accurate timing, accessibility, and reliable scoring must all be validated first.</p>
    {error && <p role="alert" className="muted">{error}</p>}
    {!error && !plans.length && <p className="muted">Loading exam structures…</p>}
    <div className="exam-module-grid">
      {plans.map(plan=><article className="exam-module-description" key={plan.id}>
        <h4>{plan.title}</h4>
        <p>{plan.coverage.totalQuestions} questions · {plan.coverage.totalMinutes} minutes</p>
        <p className="muted">{plan.description}</p>
        {plan.modules.map(module=><p key={module.title}>
          {module.title}: {module.questions} questions / {module.minutes} min
        </p>)}
        <p className="muted">Original questions in Studio's shared bank: {plan.coverage.available.rw} Reading & Writing and {plan.coverage.available.math} Math.
        Additional questions needed for this blueprint: {plan.coverage.shortage.rw} Reading & Writing and {plan.coverage.shortage.math} Math.</p>
        <p><strong>Full simulation: Not available yet.</strong></p>
        <a href={plan.sourceUrl} target="_blank" rel="noopener noreferrer" className="btn ghost small">Official exam structure</a>
      </article>)}
    </div>
  </section>;
}
