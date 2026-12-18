"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { GraphPanel } from "./GraphPanel";

import { useState } from "react";
import {
  ArrowRight, BookOpen, Calculator, ChartNoAxesCombined, Clock3,
  ExternalLink, FileCheck2, GraduationCap, CalendarDays, ListChecks,
  MessageCircle, RotateCcw, Target, Coffee, BookOpenCheck, Compass,
} from "lucide-react";
import type { Page } from "@/features/studio/model";
import { SAT_PRACTICE_MODULES, SAT_BREAK_SECONDS } from "@/lib/domain/mock-exams";

const learningSteps = [
  {
    title:"Set a baseline", Icon:Target,
    detail:"Take an official Bluebook practice test. Record your Reading & Writing and Math scores, then use the report to choose one or two skills to improve.",
    actions:[{label:"Score Progress",page:"history"}],
  },
  {
    title:"Practice with a purpose", Icon:BookOpenCheck,
    detail:"Learn the concept, work through an example, and practice a targeted skill at the right difficulty. Explain your reasoning before checking the answer.",
    actions:[{label:"Lessons",page:"concepts"},{label:"Practice",page:"practice"}],
  },
  {
    title:"Review your mistakes", Icon:RotateCcw,
    detail:"Read the explanation, identify the step you missed, and save questions worth revisiting. Return to them after a few days.",
    actions:[{label:"Mistake-to-Mastery",page:"mistakes"},{label:"Saved Questions",page:"bookmarks"}],
  },
  {
    title:"Space your study sessions", Icon:CalendarDays,
    detail:"Plan short, regular study sessions. Alternate topics, set a realistic daily goal, and compare your completed work with your plan.",
    actions:[{label:"Study Planner",page:"plan"},{label:"Calendar",page:"calendar"}],
  },
  {
    title:"Build exam pacing", Icon:Clock3,
    detail:"Use compact practice for timed modules, then take a full-length SAT Studio exam with a scheduled break. Try adaptive practice or use Bluebook for official tests.",
    actions:[{label:"SAT Exam Simulator",page:"exams"}],
  },
] satisfies {title:string;Icon:typeof Target;detail:string;actions:{label:string;page:Page}[]}[];

const officialResources = [
  {
    title:"Bluebook", provider:"College Board", Icon:FileCheck2, tone:"blue",
    description:"Take official digital SAT practice tests in the official testing application.",
    type:"Digital practice tests",
    href:"https://satsuite.collegeboard.org/practice/practice-tests/bluebook",
    action:"Open Bluebook practice",
  },
  {
    title:"Official practice tests", provider:"College Board", Icon:BookOpen, tone:"violet",
    description:"Explore College Board's official practice test materials, including paper practice resources.",
    type:"Practice materials",
    href:"https://satsuite.collegeboard.org/practice/practice-tests",
    action:"Browse practice tests",
  },
  {
    title:"Student Question Bank", provider:"College Board", Icon:ListChecks, tone:"teal",
    description:"Find official SAT practice questions to focus on a particular section or skill.",
    type:"Question practice",
    href:"https://satsuite.collegeboard.org/practice/student-question-bank",
    action:"Open official question bank",
  },
  {
    title:"Official SAT Prep", provider:"Khan Academy", Icon:GraduationCap, tone:"amber",
    description:"Study digital SAT concepts and practice skills with Khan Academy's SAT preparation materials.",
    type:"Lessons and practice",
    href:"https://www.khanacademy.org/test-prep/digital-sat",
    action:"Open Khan Academy",
  },
] as const;

function OfficialResourceLink({resource}:{resource:typeof officialResources[number]}){
  const Icon=resource.Icon;
  return <article className="card sat-guide__resource" data-tone={resource.tone}>
    <div className="sat-guide__resource-top">
      <span className="sat-guide__resource-icon"><Icon size={25} strokeWidth={1.8} aria-hidden="true"/></span>
      <span className="sat-guide__resource-type">{resource.type}</span>
    </div>
    <div><span className="sat-guide__provider">{resource.provider}</span><h3>{resource.title}</h3></div>
    <p>{resource.description}</p>
    <a className="btn secondary" href={resource.href} target="_blank" rel="noopener noreferrer">{resource.action}<ExternalLink size={16} aria-hidden="true"/></a>
  </article>;
}

function ExamStructure({onNavigate}:{onNavigate:(page:Page)=>void}){
  const { t: ui } = useInterfaceLanguage();
  const questionCount=SAT_PRACTICE_MODULES.reduce((total,item)=>total+item.count,0);
  const testMinutes=SAT_PRACTICE_MODULES.reduce((total,item)=>total+item.durationSeconds,0)/60;
  const breakMinutes=SAT_BREAK_SECONDS/60;
  return <section className="card sat-guide__structure" aria-labelledby="sat-guide-format">
    <div className="sat-guide__card-title"><span className="sat-guide__section-icon"><Clock3 size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3 id="sat-guide-format">{ui("Digital SAT format")}</h3></div>
    <div className="sat-guide__format-metrics">
      <div><strong>{questionCount}</strong><span>{ui("Questions")}</span></div>
      <div><strong>{testMinutes} {ui("min")}</strong><span>{ui("Testing time")}</span></div>
    </div>
    <div className="sat-guide__sequence">
      {SAT_PRACTICE_MODULES.map((module,index)=><div key={module.title}>
        {index===2&&<div className="sat-guide__break"><Coffee size={16} aria-hidden="true"/><span>{ui("Scheduled break")}</span><strong>{breakMinutes} {ui("min")}</strong></div>}
        <div className="sat-guide__module" data-section={module.section}>
          <span className="sat-guide__module-icon">{module.section==="rw"?<BookOpen size={17} aria-hidden="true"/>:<Calculator size={17} aria-hidden="true"/>}</span>
          <div><strong>{ui(module.title)}</strong><span>{module.count} {ui("questions")}</span></div>
          <small>{module.durationSeconds/60} {ui("min")}</small>
        </div>
      </div>)}
    </div>
    <button type="button" className="btn secondary" onClick={()=>onNavigate("exams")}>{ui("Open SAT Exam Simulator")} <ArrowRight size={16} aria-hidden="true"/></button>
  </section>;
}

export function MethodologyPanel({onAskTutor,onNavigate}:{
  onAskTutor:(context:"studio"|"methodology")=>void;
  onNavigate:(page:Page)=>void;
}){
  const { t: ui } = useInterfaceLanguage();
  const [view,setView]=useState<"guide"|"resources"|"graph">("guide");
  return <div className="sat-guide">
    <header className="sat-guide__header">
      <h2>{ui("SAT Study Guide")}</h2>
      <p>{ui("Plan a study session, graph a function or visit external practice sites.")}</p>
    </header>
    <div className="sat-guide__tabs" role="group" aria-label={ui("SAT study resources view")}>
      <button type="button" aria-pressed={view==="guide"} onClick={()=>setView("guide")}><Compass size={19} aria-hidden="true"/> {ui("Study guide")}</button>
      <button type="button" aria-pressed={view==="resources"} onClick={()=>setView("resources")}><BookOpen size={19} aria-hidden="true"/> {ui("Official resources")}</button>
      <button type="button" aria-pressed={view==="graph"} onClick={()=>setView("graph")}><Calculator size={19} aria-hidden="true"/> {ui("Graphing Calculator")}</button>
    </div>
    {view==="graph"?<GraphPanel/>:view==="guide"?<div className="sat-guide__layout">
      <div className="sat-guide__main">
        <section className="card sat-guide__steps" aria-labelledby="sat-guide-routine">
          <div className="sat-guide__card-title"><span className="sat-guide__section-icon"><Target size={22} strokeWidth={1.8} aria-hidden="true"/></span><div><h3 id="sat-guide-routine">{ui("Learn, review, repeat")}</h3><p>{ui("A practical study routine")}</p></div></div>
          <ol>
            {learningSteps.map(({title,Icon,detail,actions},index)=><li key={title} className="sat-guide__step">
              <span className="sat-guide__step-number" aria-hidden="true">{String(index+1).padStart(2,"0")}</span>
              <div className="sat-guide__step-content">
                <h4><Icon size={19} strokeWidth={1.8} aria-hidden="true"/>{ui(title)}</h4>
                <p>{ui(detail)}</p>
                <div className="sat-guide__step-actions">
                  {actions.map(action=><button type="button" key={action.page} className="btn ghost small" onClick={()=>onNavigate(action.page)}>{ui(action.label)}<ArrowRight size={14} aria-hidden="true"/></button>)}
                  {index===0&&<button type="button" className="btn ghost small" onClick={()=>setView("resources")}>{ui("Official practice tests")} <ArrowRight size={14} aria-hidden="true"/></button>}
                </div>
              </div>
            </li>)}
          </ol>
        </section>
        <section className="card sat-guide__results" aria-labelledby="sat-guide-results">
          <div className="sat-guide__card-title"><span className="sat-guide__section-icon"><ChartNoAxesCombined size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3 id="sat-guide-results">{ui("Understand your results")}</h3></div>
          <p>{ui("SAT Studio practice and mock-exam results report accuracy, not official SAT scores. Log scaled scores only from official test reports.")}</p>
          <button type="button" className="btn secondary" onClick={()=>onNavigate("insights")}>{ui("View practice analytics")} <ArrowRight size={16} aria-hidden="true"/></button>
        </section>
      </div>
      <aside className="sat-guide__aside">
        <ExamStructure onNavigate={onNavigate}/>
        <section className="card sat-guide__tutor" aria-labelledby="sat-guide-tutor-title">
          <div className="sat-guide__card-title"><span className="sat-guide__section-icon"><MessageCircle size={21} strokeWidth={1.8} aria-hidden="true"/></span><h3 id="sat-guide-tutor-title">{ui("Need help?")}</h3></div>
          <p>{ui("When AI is available, ask for help with a routine or a study tool.")}</p>
          <button type="button" className="btn primary" onClick={()=>onAskTutor("methodology")}>{ui("Ask about your study routine")} <ArrowRight size={16} aria-hidden="true"/></button>
          <button type="button" className="btn ghost" onClick={()=>onAskTutor("studio")}>{ui("Ask about SAT Studio")} <ArrowRight size={16} aria-hidden="true"/></button>
        </section>
      </aside>
    </div>:<div className="sat-guide__official" aria-label={ui("Official SAT preparation resources")}>
      <div className="sat-guide__official-header"><div><h3>{ui("Official SAT resources")}</h3><p>{ui("Practice with College Board and Khan Academy. Links open in a new tab.")}</p></div><span className="sat-guide__official-mark"><ExternalLink size={15} aria-hidden="true"/> {ui("External resources")}</span></div>
      <div className="sat-guide__resources-grid">{officialResources.map(resource=><OfficialResourceLink key={resource.href} resource={resource}/>)}</div>
      <section className="card sat-guide__studio" aria-label={ui("Practice in SAT Studio")}>
        <span className="sat-guide__section-icon"><BookOpenCheck size={23} strokeWidth={1.8} aria-hidden="true"/></span>
        <div><h3>{ui("Practice in SAT Studio")}</h3><p>{ui("Our original SAT-style questions and timed practice complement official materials.")}</p></div>
        <button type="button" className="btn primary" onClick={()=>onNavigate("practice")}>{ui("Open practice")} <ArrowRight size={16} aria-hidden="true"/></button>
      </section>
    </div>}
  </div>;
}
