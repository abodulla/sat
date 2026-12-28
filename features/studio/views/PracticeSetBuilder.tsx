"use client";

import { OFFLINE_LIMIT } from "@/lib/client/offline-practice";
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
  "offlinePractice" | "openDiagnostic" | "changeData" | "showToast">;

const SUBJECTS = [
  { id:"rw", title:"Reading & Writing", detail:"Comprehension, grammar & expression", Icon:BookOpen },
  { id:"math", title:"Math", detail:"Algebra, geometry & problem solving", Icon:Calculator },
  { id:"all", title:"Mixed practice", detail:"Choose from either SAT section", Icon:Layers },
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
  offlinePractice,practice,setPractice,practiceBusy,beginPractice,openDiagnostic,changeData,showToast,
}:Props) {
  const [numericPracticeOpened,setNumericPracticeOpened]=useState(false);
  const skills=satSkills(practice.section,practice.category);
  const selectedSkill=skills.find(skill=>skill.id===practice.skill);
  const selectedTopic=selectedSkill?.domain ?? practice.category;
  const selectedSubject=selectedTopic==="all"?practice.section:selectedSkill?.section ?? skills[0]?.section;
  const subject=SUBJECTS.find(item=>item.id===selectedSubject)??SUBJECTS[2];
  const categories=practice.section==="rw"?RW_CATEGORIES:
    practice.section==="math"?MATH_CATEGORIES:[...RW_CATEGORIES,...MATH_CATEGORIES];
  const skillLabel=selectedSkill?.label??"All skills";
  const difficultyLabel=DIFFICULTIES.find(item=>item.id===practice.difficulty)?.label??"All levels";
  const available = practice.freshOnly ? undefined : practice.practiceTotal;
  const sessionSize = available === undefined ? practice.count : Math.min(available, practice.count);
  const timerLabel=practice.timerMinutes===0?"Untimed":practice.timerMinutes+" min";

  return <div className="practice-builder">
    <header className="practice-builder__header">
      <h2>Choose your next practice set</h2>
      <p>Choose a focus and a question limit. Resume unfinished practice here.</p>
    </header>

    {practice.freshOnly&&<div className="practice-builder__fresh" role="status">
      <span className="practice-builder__fresh-icon"><Target size={21} aria-hidden="true"/></span>
      <div><strong>New-question review</strong><p>Practice up to {practice.count} questions outside your saved practice and exam history. Your set may be shorter if fewer questions match.</p></div>
      <button type="button" className="btn ghost small" disabled={practiceBusy}
        onClick={()=>setPractice(p=>({...p,freshOnly:false}))}>Use all eligible questions</button>
    </div>}

    <div className="practice-builder__quick">
      <span>
        <strong>{subject.title}</strong>
        <small>{selectedTopic === "all" ? "All topics" : selectedTopic} · {skillLabel}</small>
        <small>{difficultyLabel} · {timerLabel}</small>
      </span>
      <button type="button" className="btn primary" onClick={beginPractice} disabled={practiceBusy || available === 0}>
        <Play size={15} aria-hidden />
        {practiceBusy ? "Preparing…" : (available===undefined ? "Start up to " : "Start ") + sessionSize + (sessionSize === 1 ? " question" : " questions")}
      </button>
    </div>
    <div className="practice-builder__layout">
      <div className="practice-builder__main">
        <section className="card practice-builder__card" aria-labelledby="practice-focus-title">
          <div className="practice-builder__card-heading">
            <span className="practice-builder__heading-icon"><BookOpen size={20} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-focus-title">Practice focus</h3>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-subject-label">Subject</h4>
            <div className="practice-builder__subjects" role="group" aria-labelledby="practice-subject-label">
              {SUBJECTS.map(({id,title,detail,Icon})=><div key={id} data-subject={id}
                className={`practice-builder__subject ${practice.section===id?"selected":""}`}>
                <span className="practice-builder__subject-top">
                  <span className="practice-builder__subject-icon"><Icon size={23} strokeWidth={1.8} aria-hidden="true"/></span>
                  <span className="practice-builder__selection" aria-hidden="true">{practice.section===id&&<Check size={13} strokeWidth={2.8}/>}</span>
                </span>
                <button type="button" className={`practice-builder__subject-title ${practice.section===id?"selected":""}`}
                  aria-describedby={"practice-detail-"+id} aria-pressed={practice.section===id} disabled={practiceBusy}
                  onClick={()=>setPractice(p=>p.section===id?p:({...p,section:id,category:"all",skill:undefined,practiceTotal:undefined,freshOnly:false}))}>
                  {title}
                </button>
                <span id={"practice-detail-"+id} className="practice-builder__subject-description">{detail}</span>
              </div>)}
            </div>
          </div>
          <div className="practice-builder__fields">
            <div className="practice-builder__field">
              <label htmlFor="practice-topic">Topic</label>
              <div className="practice-builder__select">
                <select id="practice-topic" value={practice.category} disabled={practiceBusy}
                  onChange={event=>{const category=event.target.value;setPractice(p=>({...p,category,skill:undefined,practiceTotal:undefined,freshOnly:false}));}}>
                  <option value="all">All topics</option>
                  {categories.map(category=><option key={category} value={category}>{category}</option>)}
                </select><ChevronDown size={16} aria-hidden="true"/>
              </div>
            </div>
            <div className="practice-builder__field">
              <label htmlFor="practice-skill">Skill</label>
              <div className="practice-builder__select">
                <select id="practice-skill" value={practice.skill??"all"} disabled={practiceBusy}
                  onChange={event=>{const skill=event.target.value;setPractice(p=>({...p,skill,practiceTotal:undefined,freshOnly:false}));}}>
                  <option value="all">All skills</option>
                  {skills.map(skill=><option key={skill.id} value={skill.id}>{skill.label}</option>)}
                </select><ChevronDown size={16} aria-hidden="true"/>
              </div>
            </div>
          </div>
          {(practice.section !== selectedSubject || practice.category !== selectedTopic) && (
            <p className="practice-builder__availability" role="status">
              {selectedSkill ? "This skill" : "This topic"} limits your set to {subject.title} · {selectedTopic}.
            </p>
          )}
        </section>

        <section className="card practice-builder__card" aria-labelledby="practice-settings-title">
          <div className="practice-builder__card-heading">
            <span className="practice-builder__heading-icon"><SlidersHorizontal size={20} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-settings-title">Session settings</h3>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-count-label">Question limit</h4>
            <div className="practice-builder__options practice-builder__options--count" role="group" aria-labelledby="practice-count-label">
              {COUNTS.map(count=><button key={count} type="button"
                className={`practice-builder__choice ${practice.count===count?"selected":""}`}
                aria-label={count+" "+"questions"} aria-pressed={practice.count===count} disabled={practiceBusy}
                onClick={()=>setPractice(p=>({...p,count}))}>
                <strong>{count}</strong>{" "}<span>questions</span>
              </button>)}
            </div>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-difficulty-label">Difficulty</h4>
            <div className="practice-builder__options practice-builder__options--difficulty" role="group" aria-labelledby="practice-difficulty-label">
              {DIFFICULTIES.map(({id,label})=><button key={id} type="button"
                className={`practice-builder__choice ${practice.difficulty===id?"selected":""}`}
                aria-pressed={practice.difficulty===id} disabled={practiceBusy}
                data-difficulty={id} onClick={()=>setPractice(p=>p.difficulty===id?p:({...p,difficulty:id,practiceTotal:undefined,freshOnly:false}))}>
                {id!=="all"&&<span className="practice-builder__difficulty-dot" aria-hidden="true"/>}{label}
              </button>)}
            </div>
          </div>
          <div className="practice-builder__group">
            <h4 id="practice-timer-label">Timer</h4>
            <div className="practice-builder__options practice-builder__options--timer" role="group" aria-labelledby="practice-timer-label">
              {TIMERS.map(timerMinutes=><button key={timerMinutes} type="button"
                className={`practice-builder__choice ${practice.timerMinutes===timerMinutes?"selected":""}`}
                aria-pressed={practice.timerMinutes===timerMinutes} disabled={practiceBusy}
                onClick={()=>setPractice(p=>({...p,timerMinutes}))}>
                {timerMinutes===0?"Untimed":timerMinutes+" min"}
              </button>)}
            </div>
          </div>
        </section>
      </div>

      <aside className="practice-builder__aside">
        <section className="card practice-builder__summary" aria-labelledby="practice-summary-title">
          <div className="practice-builder__summary-top">
            <span className="practice-builder__heading-icon"><ListChecks size={21} strokeWidth={1.8} aria-hidden="true"/></span>
            <h3 id="practice-summary-title">Your session</h3>
          </div>
          <div className="practice-builder__summary-subject">
            <subject.Icon size={25} strokeWidth={1.8} aria-hidden="true"/>
            <div><strong>{subject.title}</strong><span>{practice.freshOnly?"Past attempts excluded":"SAT-style practice"}</span></div>
          </div>
          <div className="practice-builder__summary-metrics">
            <div><ListChecks size={17} aria-hidden="true"/><strong>{sessionSize}</strong><span>{available !== undefined ? (sessionSize === 1 ? "Question" : "Questions") : "Question limit"}</span></div>
            <div><Clock3 size={17} aria-hidden="true"/><strong>{timerLabel}</strong><span>Session timer</span></div>
          </div>
          <dl className="practice-builder__summary-facts">
            <div><dt>Topic</dt><dd>{selectedTopic==="all"?"All topics":selectedTopic}</dd></div>
            <div><dt>Skill</dt><dd>{skillLabel}</dd></div>
            <div><dt>Difficulty</dt><dd>{difficultyLabel}</dd></div>
          </dl>
          {!practice.freshOnly && (available === undefined || available < practice.count) && (
            <p className="practice-builder__availability" role="status">
              {available === undefined
                ? "Your set may be shorter if fewer questions match."
                : `${available} ${available === 1 ? "question matches" : "questions match"} these filters. Choose a broader skill or difficulty for a longer set.`}
            </p>
          )}
          <button type="button" className="btn primary wide practice-builder__start"
            onClick={beginPractice} disabled={practiceBusy || available === 0}>
            <Play size={17} aria-hidden="true"/>
            <span>{practiceBusy?"Preparing questions…":"Start practice session"}</span>
            <ArrowRight size={17} aria-hidden="true"/>
          </button>
          {!practice.freshOnly && <>
            <button type="button" className="btn secondary wide practice-builder__start"
              onClick={offlinePractice.prepare} disabled={practiceBusy || available===0 || offlinePractice.sets.length>=OFFLINE_LIMIT}>
              Download for offline practice
            </button>
            <p className="practice-builder__fine-print">Use a private device and keep this tab open for offline access. Signing out or switching accounts clears unsynced answers.</p>
          </>}
        </section>
        {!practice.freshOnly&&<section className="card practice-builder__diagnostic" aria-labelledby="practice-diagnostic-title">
          <div className="practice-builder__diagnostic-heading">
            <span className="practice-builder__diagnostic-icon"><Target size={22} strokeWidth={1.8} aria-hidden="true"/></span>
            <div><h3 id="practice-diagnostic-title">SAT diagnostic</h3><p>{DIAGNOSTIC_QUESTION_COUNT} questions · Untimed</p></div>
          </div>
          <p>Find your strengths and identify the skills to work on next.</p>
          <button type="button" className="btn secondary" disabled={practiceBusy} onClick={openDiagnostic}>
            Start SAT diagnostic <ArrowRight size={16} aria-hidden="true"/>
          </button>
        </section>}
      </aside>
    </div>

    {!practice.freshOnly&&<details className="card practice-builder__numeric" onToggle={event=>{
      if(event.currentTarget.open)setNumericPracticeOpened(true);
    }}>
      <summary>
        <span className="practice-builder__numeric-icon"><Calculator size={22} strokeWidth={1.8} aria-hidden="true"/></span>
        <span className="practice-builder__numeric-label"><strong>Numeric-entry Math practice</strong><small>12 questions · Untimed · Type your own answers</small></span>
        <ChevronDown className="practice-builder__numeric-chevron" size={19} aria-hidden="true"/>
      </summary>
      {numericPracticeOpened&&<div className="practice-builder__numeric-body">
        <MathResponsePanel onChange={changeData} onToast={showToast}/>
      </div>}
    </details>}
  </div>;
}
