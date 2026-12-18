"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import {
  ArrowRight, BookOpen, Calculator, Check, ChevronDown, Clock3,
  Layers, ListChecks, Play, SlidersHorizontal, Target,
} from "lucide-react";
import { MathResponsePanel } from "@/features/exams/MathResponsePanel";
import { DIAGNOSTIC_QUESTION_COUNT } from "@/lib/domain/diagnostic";
import { satSkills } from "@/lib/domain/sat-skills";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import type { StudioViewProps } from "../useStudioController";

type Props = Pick<StudioViewProps,
  "practice" | "setPractice" | "practiceBusy" | "beginPractice" |
  "openDiagnostic" | "changeData" | "showToast">;

const SUBJECTS = [
  { id:"rw", title:"Reading & Writing", detail:"Comprehension, grammar & expression", Icon:BookOpen },
  { id:"math", title:"Math", detail:"Algebra, geometry & problem solving", Icon:Calculator },
  { id:"all", title:"Mixed practice", detail:"Questions from both SAT sections", Icon:Layers },
] as const;
const COUNTS = [5,8,10,12,20,27] as const;
const DIFFICULTIES = [
  {id:"all",label:"All levels"},
  {id:"easy",label:"Easy"},
  {id:"medium",label:"Medium"},
  {id:"hard",label:"Hard"},
] as const;
const TIMERS = [0,15,25,32,35,60] as const;

export function PracticeSetBuilder({
  practice,setPractice,practiceBusy,beginPractice,openDiagnostic,changeData,showToast,
}:Props) {
  const { t: ui } = useInterfaceLanguage();
  const [numericPracticeOpened,setNumericPracticeOpened]=useState(false);
  const subject=SUBJECTS.find(item=>item.id===practice.section)??SUBJECTS[0];
  const categories=practice.section==="rw"?RW_CATEGORIES:
    practice.section==="math"?MATH_CATEGORIES:[...RW_CATEGORIES,...MATH_CATEGORIES];
  const skills=satSkills(practice.section,practice.category);
  const skillLabel=skills.find(skill=>skill.id===practice.skill)?.label??"All skills";
  const difficultyLabel=DIFFICULTIES.find(item=>item.id===practice.difficulty)?.label??"All levels";
  const timerLabel=practice.timerMinutes===0?"Untimed":practice.timerMinutes+" min";

  return <div className="practice-builder">
    <header className="practice-builder__header">
      <h2>{ui("Choose your next practice set")}</h2>
      <p>{ui("Customize your focus and practice at your own pace.")}</p>
    </header>

    {practice.freshOnly&&<div className="practice-builder__fresh" role="status">
      <span className="practice-builder__fresh-icon"><Target size={21} aria-hidden="true"/></span>
      <div><strong>{ui("New-question review")}</strong><p>{ui("This set excludes recently reviewed questions. It starts only if")} {practice.count} {ui("unseen questions are available.")}</p></div>
      <button type="button" className="btn ghost small" disabled={practiceBusy}
        onClick={()=>setPractice(p=>({...p,freshOnly:false}))}>{ui("Use all eligible questions")}</button>
    </div>}

    <div className="practice-builder__quick">
      <span>
        <strong>{ui(subject.title)}</strong>
        <small>{practice.category === "all" ? ui("All topics") : ui(practice.category)} · {ui(skillLabel)}</small>
        <small>{ui(difficultyLabel)} · {ui(timerLabel)}</small>
      </span>
      <button type="button" className="btn primary" onClick={beginPractice} disabled={practiceBusy}>
        <Play size={15} aria-hidden />
        {practiceBusy ? ui("Preparing…") : "Start " + practice.count + " questions"}
      </button>
    </div>
    <div className="practice-builder__layout">
      <div className="practice-builder__main">
        <section className="card practice-builder__card" aria-labelledby="practice-focus-title">
          <div className="practice-builder__card-heading">
            <span className="practice-builder__heading-icon"><BookOpen size={20} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-focus-title">{ui("Practice focus")}</h3>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-subject-label">{ui("Subject")}</h4>
            <div className="practice-builder__subjects" role="group" aria-labelledby="practice-subject-label">
              {SUBJECTS.map(({id,title,detail,Icon})=><div key={id} data-subject={id}
                className={`practice-builder__subject ${practice.section===id?"selected":""}`}>
                <span className="practice-builder__subject-top">
                  <span className="practice-builder__subject-icon"><Icon size={23} strokeWidth={1.8} aria-hidden="true"/></span>
                  <span className="practice-builder__selection" aria-hidden="true">{practice.section===id&&<Check size={13} strokeWidth={2.8}/>}</span>
                </span>
                <button type="button" className={`practice-builder__subject-title ${practice.section===id?"selected":""}`}
                  aria-describedby={"practice-detail-"+id} aria-pressed={practice.section===id} disabled={practiceBusy}
                  onClick={()=>setPractice(p=>({...p,section:id,category:"all",skill:undefined,freshOnly:false}))}>
                  {ui(title)}
                </button>
                <span id={"practice-detail-"+id} className="practice-builder__subject-description">{ui(detail)}</span>
              </div>)}
            </div>
          </div>
          <div className="practice-builder__fields">
            <div className="practice-builder__field">
              <label htmlFor="practice-topic">{ui("Topic")}</label>
              <div className="practice-builder__select">
                <select id="practice-topic" value={practice.category} disabled={practiceBusy}
                  onChange={event=>{const category=event.target.value;setPractice(p=>({...p,category,skill:undefined,freshOnly:false}));}}>
                  <option value="all">{ui("All topics")}</option>
                  {categories.map(category=><option key={category} value={category}>{ui(category)}</option>)}
                </select><ChevronDown size={16} aria-hidden="true"/>
              </div>
            </div>
            <div className="practice-builder__field">
              <label htmlFor="practice-skill">{ui("Skill")}</label>
              <div className="practice-builder__select">
                <select id="practice-skill" value={practice.skill??"all"} disabled={practiceBusy}
                  onChange={event=>{const skill=event.target.value;setPractice(p=>({...p,skill,freshOnly:false}));}}>
                  <option value="all">{ui("All skills")}</option>
                  {skills.map(skill=><option key={skill.id} value={skill.id}>{ui(skill.label)}</option>)}
                </select><ChevronDown size={16} aria-hidden="true"/>
              </div>
            </div>
          </div>
        </section>

        <section className="card practice-builder__card" aria-labelledby="practice-settings-title">
          <div className="practice-builder__card-heading">
            <span className="practice-builder__heading-icon"><SlidersHorizontal size={20} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-settings-title">{ui("Session settings")}</h3>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-count-label">{ui("Question count")}</h4>
            <div className="practice-builder__options practice-builder__options--count" role="group" aria-labelledby="practice-count-label">
              {COUNTS.map(count=><button key={count} type="button"
                className={`practice-builder__choice ${practice.count===count?"selected":""}`}
                aria-label={count+" "+ui("questions")} aria-pressed={practice.count===count} disabled={practiceBusy}
                onClick={()=>setPractice(p=>({...p,count,freshOnly:false}))}>
                <strong>{count}</strong>{" "}<span>{ui("questions")}</span>
              </button>)}
            </div>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-difficulty-label">{ui("Difficulty")}</h4>
            <div className="practice-builder__options practice-builder__options--difficulty" role="group" aria-labelledby="practice-difficulty-label">
              {DIFFICULTIES.map(({id,label})=><button key={id} type="button"
                className={`practice-builder__choice ${practice.difficulty===id?"selected":""}`}
                aria-pressed={practice.difficulty===id} disabled={practiceBusy}
                data-difficulty={id} onClick={()=>setPractice(p=>({...p,difficulty:id,freshOnly:false}))}>
                {id!=="all"&&<span className="practice-builder__difficulty-dot" aria-hidden="true"/>}{ui(label)}
              </button>)}
            </div>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-timer-label">{ui("Timer")}</h4>
            <div className="practice-builder__options practice-builder__options--timer" role="group" aria-labelledby="practice-timer-label">
              {TIMERS.map(timerMinutes=><button key={timerMinutes} type="button"
                className={`practice-builder__choice ${practice.timerMinutes===timerMinutes?"selected":""}`}
                aria-pressed={practice.timerMinutes===timerMinutes} disabled={practiceBusy}
                onClick={()=>setPractice(p=>({...p,timerMinutes}))}>
                {timerMinutes===0?ui("Untimed"):timerMinutes+" min"}
              </button>)}
            </div>
          </div>
        </section>
      </div>

      <aside className="practice-builder__aside">
        <section className="card practice-builder__summary" aria-labelledby="practice-summary-title">
          <div className="practice-builder__summary-top">
            <span className="practice-builder__heading-icon"><ListChecks size={21} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-summary-title">{ui("Your session")}</h3>
          </div>
          <div className="practice-builder__summary-subject">
            <subject.Icon size={25} strokeWidth={1.8} aria-hidden="true"/>
            <div><strong>{ui(subject.title)}</strong><span>{practice.freshOnly?ui("Unseen questions only"):ui("SAT-style practice")}</span></div>
          </div>
          <div className="practice-builder__summary-metrics">
            <div><ListChecks size={17} aria-hidden="true"/><strong>{practice.count}</strong><span>{ui("Question target")}</span></div>
            <div><Clock3 size={17} aria-hidden="true"/><strong>{ui(timerLabel)}</strong><span>{ui("Session timer")}</span></div>
          </div>
          <dl className="practice-builder__summary-facts">
            <div><dt>{ui("Topic")}</dt><dd>{practice.category==="all"?ui("All topics"):practice.category}</dd></div>
            <div><dt>{ui("Skill")}</dt><dd>{ui(skillLabel)}</dd></div>
            <div><dt>{ui("Difficulty")}</dt><dd>{ui(difficultyLabel)}</dd></div>
          </dl>
          <button type="button" className="btn primary wide practice-builder__start"
            onClick={beginPractice} disabled={practiceBusy}>
            <Play size={17} aria-hidden="true"/>
            <span>{practiceBusy?ui("Preparing questions…"):ui("Start practice session")}</span>
            <ArrowRight size={17} aria-hidden="true"/>
          </button>
          <p className="practice-builder__fine-print">{ui("Practice accuracy, not an official SAT score.")}</p>
        </section>
        {!practice.freshOnly&&<section className="card practice-builder__diagnostic" aria-labelledby="practice-diagnostic-title">
          <div className="practice-builder__diagnostic-heading">
            <span className="practice-builder__diagnostic-icon"><Target size={22} strokeWidth={1.8} aria-hidden="true"/></span>
            <div><h3 id="practice-diagnostic-title">{ui("SAT diagnostic")}</h3><p>{DIAGNOSTIC_QUESTION_COUNT} {ui("questions · Untimed")}</p></div>
          </div>
          <p>{ui("Find your strengths and identify the skills to work on next.")}</p>
          <button type="button" className="btn secondary" disabled={practiceBusy} onClick={openDiagnostic}>
            {ui("Start SAT diagnostic")} <ArrowRight size={16} aria-hidden="true"/>
          </button>
        </section>}
      </aside>
    </div>

    {!practice.freshOnly&&<details className="card practice-builder__numeric" onToggle={event=>{
      if(event.currentTarget.open)setNumericPracticeOpened(true);
    }}>
      <summary>
        <span className="practice-builder__numeric-icon"><Calculator size={22} strokeWidth={1.8} aria-hidden="true"/></span>
        <span className="practice-builder__numeric-label"><strong>{ui("Numeric-entry Math practice")}</strong><small>{ui("12 questions · Untimed · Type your own answers")}</small></span>
        <ChevronDown className="practice-builder__numeric-chevron" size={19} aria-hidden="true"/>
      </summary>
      {numericPracticeOpened&&<div className="practice-builder__numeric-body">
        <MathResponsePanel onChange={changeData} onToast={showToast}/>
      </div>}
    </details>}
  </div>;
}
