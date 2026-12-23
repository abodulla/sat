"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Calculator, Check, Clock3, Coffee, Flag, ListChecks, Play, ShieldCheck } from "lucide-react";
import type { ExamFormat,PublishedSatAttempt } from "@/lib/domain/exam-types";
import { examModules, MINI_EXAM_MODULES, SAT_BREAK_SECONDS } from "@/lib/domain/mock-exams";

type Props = { format: ExamFormat; publishedForm?:PublishedSatAttempt; busy: boolean; onStart: () => void; onCancel: () => void };
const FORMAT_TITLES: Record<ExamFormat, string> = {
  "mini-rw": MINI_EXAM_MODULES["mini-rw"].title, "mini-math": MINI_EXAM_MODULES["mini-math"].title,
  compact: "Compact mock", "sat-practice": "Full-length fixed practice",
  "adaptive-practice": "Compact adaptive practice", "sat-adaptive": "Full-length adaptive practice",
};
const STEPS = ["Exam overview", "Directions & tools", "Ready to start"] as const;

export function ExamLaunchPanel({format,publishedForm,busy,onStart,onCancel}:Props) {
  const [step,setStep]=useState(0);
  const [confirmed,setConfirmed]=useState(false);
  const heading=useRef<HTMLHeadingElement>(null);
  const fullLength=(format==="sat-practice"||format==="sat-adaptive")&&!publishedForm?.section&&publishedForm?.moduleIndex===undefined;
  const adaptive=format==="sat-adaptive"||format==="adaptive-practice";
  const modules=examModules(format,publishedForm?.moduleIndex,publishedForm?.section);
  const questionCount=modules.reduce((sum,module)=>sum+module.count,0);
  const answerMinutes=modules.reduce((sum,module)=>sum+module.durationSeconds,0)/60;
  const breakMinutes=SAT_BREAK_SECONDS/60;
  useEffect(()=>{heading.current?.focus();},[step]);
  return <section className="card exam-launch-panel exam-readiness" aria-labelledby="exam-launch-title">
    <div className="exam-readiness__top">
      <button type="button" className="btn ghost small" disabled={busy} onClick={onCancel}><ArrowLeft size={16} aria-hidden="true"/> Back to exam formats</button>
      <span><ShieldCheck size={17} aria-hidden="true"/> Exam readiness</span>
    </div>
    <ol className="exam-readiness__steps" aria-label="Exam preparation steps">
      {STEPS.map((label,index)=><li key={label} aria-current={step===index?"step":undefined} data-state={index<step?"complete":index===step?"current":"upcoming"}>
        <span>{index<step?<Check size={15} aria-hidden="true"/>:index+1}</span><strong>{label}</strong>
      </li>)}
    </ol>
    <div className="exam-readiness__body" key={step}>
      <header className="exam-readiness__heading">
        <h2 id="exam-launch-title" ref={heading} tabIndex={-1}>{step===0?"Before you begin":step===1?"Directions & tools":"Ready to start?"}</h2>
        <p>{publishedForm?publishedForm.form.title:FORMAT_TITLES[format]}{publishedForm?.section?" · "+(publishedForm.section==="math"?"Math":"Reading & Writing"):publishedForm?.moduleIndex!==undefined?" · "+modules[0].title:""}</p>
      </header>
      {step===0&&<>
        <div className="exam-launch-facts" aria-label="Exam timing summary">
          <div><ListChecks size={19} aria-hidden="true"/><strong>{questionCount}</strong><span>Questions</span></div>
          <div><Clock3 size={19} aria-hidden="true"/><strong>{answerMinutes} min</strong><span>Testing time</span></div>
          <div><BookOpen size={19} aria-hidden="true"/><strong>{modules.length}</strong><span>Modules</span></div>
          {fullLength&&<div><Coffee size={19} aria-hidden="true"/><strong>{breakMinutes} min</strong><span>Scheduled break</span></div>}
        </div>
        <section className="exam-launch-schedule" aria-labelledby="exam-launch-schedule-title">
          <h3 id="exam-launch-schedule-title">Exam sequence</h3>
          <ol>{modules.map((module,index)=><Fragment key={module.title}>
            {fullLength&&index===2&&<li className="exam-readiness__break"><span className="exam-readiness__module-icon"><Coffee size={19} aria-hidden="true"/></span><div><strong>Scheduled break</strong><span>{breakMinutes} minutes · Math begins when you continue</span></div></li>}
            <li><span className="exam-readiness__module-icon">{module.section==="rw"?<BookOpen size={19} aria-hidden="true"/>:<Calculator size={19} aria-hidden="true"/>}</span>
              <div><strong>{module.title}</strong><span>{module.count} questions · {module.durationSeconds/60} minutes</span></div>
            </li>
          </Fragment>)}</ol>
          {fullLength&&<p className="muted">Allow {answerMinutes+breakMinutes} minutes for timed work and the scheduled break.</p>}
          <p className="muted">{adaptive?"Module 2 difficulty adapts to Module 1 performance using SAT Studio's independent practice model.":"This exam uses fixed-difficulty question sets."}</p>
        </section>
      </>}
      {step===1&&<>
        <section className="exam-launch-rules" aria-label="Exam rules">
          <h3>During the exam</h3>
          <ul>
            <li>Each module is timed separately. The timer starts when the module begins and keeps running if you leave the view.</li>
            <li>Navigate freely within the current module. You cannot reopen a submitted module.</li>
            <li>Unanswered questions count as incorrect. Review your answers before submitting.</li>
            <li>Check for “Saved” before leaving. After a connection loss, retry unconfirmed answers before time runs out.</li>
            <li>If approved for extra time, choose “Extend practice time” in each module to add 50% before its deadline.</li>
          </ul>
        </section>
        <section className="exam-readiness__tools" aria-label="Available exam tools">
          {[
            ["Timer","Hide the clock until the final five minutes."],
            ["Mark for review","Flag questions and revisit them using the question map."],
            ["Option eliminator","Cross out choices without changing your answer."],
            ["Highlights & notes","Mark text and make temporary notes in this module."],
            ["Line reader","Use an adjustable reading guide."],
            ...(modules.some(item => item.section === "math") ? [["Math tools","Use Desmos, the offline calculator or the formula reference during Math."]] : []),
          ].map(([title,detail])=><div key={title}><strong>{title}</strong><p>{detail}</p></div>)}
        </section>
        <p className="muted">This independent simulator reports practice accuracy, not official SAT scaled scores.</p>
      </>}
      {step===2&&<div className="exam-readiness__confirm">
        <span className="exam-readiness__ready-icon"><Flag size={30} aria-hidden="true"/></span>
        <h3>Start {modules[0].title}</h3>
        <p>{modules[0].count} questions · {modules[0].durationSeconds/60} minutes</p>
        <p>Have a quiet workspace and a reliable internet connection. The first module starts immediately when you begin.</p>
        <label className="exam-launch-confirmation"><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/>
          <span>I understand that the timer starts immediately and submitted modules cannot be reopened.</span>
        </label>
      </div>}
    </div>
    <div className="exam-launch-actions">
      <button type="button" className="btn ghost" disabled={busy} onClick={()=>step===0?onCancel():setStep(previous=>previous-1)}>{step===0?"Cancel":"Back"}</button>
      {step<2?<button type="button" className="btn primary" onClick={()=>setStep(previous=>previous+1)}>{step===0?"Continue to directions":"Continue to confirmation"}<ArrowRight size={17} aria-hidden="true"/></button>:
        <button type="button" className="btn primary" onClick={onStart} disabled={!confirmed||busy}><Play size={16} aria-hidden="true"/>{busy?"Preparing exam…":"Begin timed exam"}</button>}
    </div>
    {busy&&<p className="muted" role="status">Preparing your exam…</p>}
  </section>;
}
