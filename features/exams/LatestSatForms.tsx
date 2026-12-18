"use client";
import {useEffect,useRef,useState} from "react";
import {CalendarDays,ChevronRight,ClipboardCheck,ExternalLink,FileText,X} from "lucide-react";
import type {PublishedSatAttempt,PublishedSatForm} from "@/lib/domain/exam-types";
import {SAT_PRACTICE_MODULES,SAT_BREAK_SECONDS} from "@/lib/domain/mock-exams";

type Props={onStart:(attempt:PublishedSatAttempt)=>void};
export function LatestSatForms({onStart}:Props){
  const [forms,setForms]=useState<PublishedSatForm[]|null>(null);
  const [sections,setSections]=useState<PublishedSatForm[]>([]);
  const [selected,setSelected]=useState<PublishedSatForm|null>(null);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const launchButton=useRef<HTMLButtonElement|null>(null);
  useEffect(()=>{
    const abort=new AbortController();
    setError("");setForms(null);
    void fetch("/api/exams/forms",{cache:"no-store",signal:abort.signal,headers:{"X-SAT-Request":"1"}})
      .then(async response=>{
        if(!response.ok)throw Error("Could not load published exams.");
        return response.json() as Promise<{forms:PublishedSatForm[];sections?:PublishedSatForm[]}>;
      })
      .then(payload=>{if(!abort.signal.aborted){setForms(payload.forms);setSections(payload.sections??[]);}})
      .catch(()=>{if(!abort.signal.aborted)setError("Could not load published exams.");});
    return()=>abort.abort();
  },[retry]);
  useEffect(()=>{
    if(selected&&dialog.current&&!dialog.current.open)dialog.current.showModal();
  },[selected]);
  function close(){dialog.current?.close();setSelected(null);launchButton.current?.focus();}
  function start(moduleIndex?:number,section?:"rw"|"math"){
    if(!selected)return;
    const attempt:PublishedSatAttempt={form:selected,...(section?{section}:{}),...(moduleIndex!==undefined?{moduleIndex}:{})};
    dialog.current?.close();
    onStart(attempt);
  }
  return <section className="latest-sat-library" aria-label="Latest SAT Exams">
    <h3>Latest SAT Exams</h3>
    {error?<div className="card latest-sat-empty" role="alert"><p>{error}</p><button type="button" className="btn secondary" onClick={()=>setRetry(value=>value+1)}>Retry</button></div>:
    forms===null?<p role="status">Loading published exams…</p>:
    forms.length===0?<div className="card latest-sat-empty">
      <CalendarDays size={25} aria-hidden="true"/>
      <h4>No exam forms published yet</h4>
      <p>Verified, authorized SAT forms will appear here when added.</p>
      <a href="https://satsuite.collegeboard.org/practice/practice-tests/bluebook" className="btn ghost" target="_blank" rel="noopener noreferrer">Open official practice tests <ExternalLink size={15} aria-hidden="true"/></a>
    </div>:<div className="latest-sat-form-grid">
      {forms.map(form=><article className="card latest-sat-form-card" key={form.id}>
        <div className="latest-sat-form-icon"><FileText size={25} aria-hidden="true"/></div>
        <h4>{form.title}</h4>
        <p>{form.demo?"Original SAT Studio practice questions":`${new Date(form.examDate+"T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})} · ${form.region} · ${form.formCode}`}</p>
        <small>98 questions · 134 minutes</small>
        <button className="btn secondary" type="button" onClick={event=>{launchButton.current=event.currentTarget;setSelected(form);}}>Open exam <ChevronRight size={16} aria-hidden="true"/></button>
      </article>)}
    </div>}
    {forms&&!error&&sections.length>0&&<>
      <h3>Independent section exams</h3>
      <p>Each set uses different questions from Forms A and B. Complete two timed modules in one subject.</p>
      <div className="latest-sat-form-grid">{sections.map(form=><article className="card independent-section-card" key={form.id}>
        <h4>{form.title}</h4>
        {(["rw","math"] as const).map(section=><button className="btn secondary" key={section} type="button"
          onClick={()=>onStart({form,section})}>
          {section==="rw"?"Reading & Writing · 54 questions · 64 min":"Math · 44 questions · 70 min"}
        </button>)}
      </article>)}</div>
    </>}
    {selected&&<dialog className="sat-form-dialog" ref={dialog} aria-labelledby="sat-form-title"
      onCancel={event=>{event.preventDefault();close();}} onClick={event=>{if(event.target===event.currentTarget)close();}}>
      <div className="sat-form-dialog__body">
        <header className="sat-form-dialog__header">
          <div><h2 id="sat-form-title">{selected.title}</h2><p>98 questions · 134 minutes</p>{selected.demo&&<p>Independent practice with original SAT Studio questions.</p>}</div>
          <button className="sat-form-close" type="button" onClick={close} aria-label="Close exam options"><X size={20} aria-hidden="true"/></button>
        </header>
        <article className="sat-form-full">
          <div className="sat-form-card-top"><ClipboardCheck size={20} aria-hidden="true"/><h3>Practice Full Exam</h3><span>98 questions</span></div>
          <p>Four timed modules in one sitting, with a {SAT_BREAK_SECONDS/60}-minute break between subjects.</p>
          <button className="btn primary" type="button" onClick={()=>start()}>Start Full Exam</button>
        </article>
        <div className="sat-form-module-grid">
          {(["rw","math"] as const).map(section=><section key={section} aria-label={section==="rw"?"Reading & Writing":"Math"}>
            <h3>{section==="rw"?"Reading & Writing":"Math"}</h3>
            <button type="button" className="btn secondary" onClick={()=>start(undefined,section)}>
              Start {section==="rw"?"Reading & Writing":"Math"} section · {section==="rw"?"54 questions · 64 min":"44 questions · 70 min"}
            </button>
            {SAT_PRACTICE_MODULES.map((module,index)=>module.section===section?<article className="sat-form-module-card" key={module.title}>
              <div className="sat-form-card-top"><h4>{section==="rw"?"RW":"Math"} Module {index%2+1}</h4><span>{module.count} questions</span></div>
              <p>{module.durationSeconds/60} minutes</p>
              <button type="button" className="btn secondary" aria-label={`Start ${module.title}`} onClick={()=>start(index)}>Start <ChevronRight size={14} aria-hidden="true"/></button>
            </article>:null)}
          </section>)}
        </div>
      </div>
    </dialog>}
  </section>;
}
