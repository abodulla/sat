"use client";

import { ArrowRight, BookOpen, CalendarDays, FileCheck2, Languages, Play, Sparkles } from "lucide-react";
import { buildDashboardSnapshot, type DashboardSnapshot } from "@/lib/domain/dashboard-snapshot";
import { localDateKey } from "@/lib/domain/study";
import { fmt } from "@/lib/client/format";
import type { Data } from "@/lib/core";
import type { Page } from "@/features/studio/model";

function ActivityStrip({snapshot}:{snapshot:DashboardSnapshot}){
  const max=Math.max(snapshot.goalMinutes,...snapshot.week.map(item=>item.minutes),1);
  return (
    <div className="mission-activity">
      <div className="mission-week-heading">
        <div><h3>Last 7 days</h3><p>Only completed practice time is counted.</p></div>
        <strong>{snapshot.weekMinutes}<span> minutes</span></strong>
      </div>
      <div className="mission-week-bars" role="img" aria-label={snapshot.week.map(
        item=>`${item.day}: ${item.minutes} minutes practiced`).join("; ")}>
        {snapshot.week.map(item=>(
          <div className="mission-week-day" key={item.day}>
            <div className="mission-week-column">
              <div className={`mission-week-fill ${item.goalMet?"met":""}`}
                style={{height:`${Math.max(item.minutes?5:0,item.minutes/max*100)}%`}}/>
            </div>
            <span>{new Date(`${item.day}T12:00:00Z`).toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"}).slice(0,2)}</span>
          </div>
        ))}
      </div>
      <div className="mission-week-bottom">
        <span>{snapshot.activeDays} active {snapshot.activeDays===1?"day":"days"} this week</span>
        <span>{snapshot.todayMinutes}/{snapshot.goalMinutes} min today</span>
      </div>
    </div>
  );
}

export function MissionControlPanel({
  data,total,gap,onNavigate,
}:{
  data:Data;total:number|null;gap:number|null;onNavigate:(page:Page)=>void;
}){
  const snapshot=buildDashboardSnapshot(data,localDateKey());
  const goalPercent=total===null?0:Math.min(100,Math.round(total/data.target*100));
  const scoreLabel=total===null?"No logged score":`${fmt(total)} / 1600`;
  const firstName=data.name.trim().split(/\s+/)[0]||"Student";
  const nextTask=snapshot.nextTask;
  return (
    <div className="mission-shell">
      <section className="mission-hero" aria-labelledby="mission-title">
        <div className="mission-hero-main">
          <span className="mission-eyebrow"><Sparkles size={15} /> YOUR SAT WORKSPACE</span>
          <h2 id="mission-title">Welcome back, <span>{firstName}.</span></h2>
          <p>Pick up where you left off. One focused session, one clearer concept, one more step toward your target.</p>
          <div className="mission-hero-actions">
            <button className="btn primary" type="button" onClick={()=>onNavigate(snapshot.hasActiveExam?"exams":"practice")}>
              {snapshot.hasActiveExam?<FileCheck2 size={17}/>:<Play size={17}/>}
              {snapshot.hasActiveExam?"Resume your mock exam":"Start focused practice"}
              <ArrowRight size={16} />
            </button>
            <button className="btn mission-secondary" type="button" onClick={()=>onNavigate("concepts")}>
              <BookOpen size={17}/> Explore lessons
            </button>
          </div>
        </div>
        <div className="mission-hero-score" aria-label="SAT score goal progress">
          <div className="mission-score-ring"
            style={{background:`conic-gradient(var(--lime) 0 ${goalPercent}%, #36425a ${goalPercent}% 100%)`}}>
            <div><strong>{total===null?"—":goalPercent+"%"}</strong><span>of target</span></div>
          </div>
          <div className="mission-score-caption">
            <span>Latest logged SAT score</span>
            <strong>{scoreLabel}</strong>
            <span>Target {fmt(data.target)} · {gap===null?"Log a test to measure the gap":`${fmt(gap)} points to go`}</span>
          </div>
          <button type="button" className="mission-score-link" onClick={()=>onNavigate("add-test")}>
            Log a test <ArrowRight size={14}/>
          </button>
        </div>
      </section>
      <div className="mission-panels">
        <button type="button" className="mission-mini-card" onClick={()=>onNavigate("calendar")}>
          <span className="mission-card-icon calendar"><CalendarDays size={19}/></span>
          <span className="mission-mini-body">
            <small>TODAY'S CHECKLIST</small>
            <strong>{snapshot.taskDueCount > 0 ?
              `${snapshot.taskDueCount} ${snapshot.taskDueCount===1?"task":"tasks"} to work on` :
              "Plan a focused session"}</strong>
            <span>{nextTask ? nextTask.title : "Add a task to your study calendar"}</span>
          </span>
          <ArrowRight size={17} className="mission-mini-arrow"/>
        </button>
        <button type="button" className="mission-mini-card" onClick={()=>onNavigate("vocabulary")}>
          <span className="mission-card-icon words"><Languages size={19}/></span>
          <span className="mission-mini-body">
            <small>VOCABULARY REVIEW</small>
            <strong>{snapshot.dueWords} {snapshot.dueWords===1?"word":"words"} due</strong>
            <span>{snapshot.dueWords?"Review cards and track recall":"Add cards or revisit your collection"}</span>
          </span>
          <ArrowRight size={17} className="mission-mini-arrow"/>
        </button>
        <button type="button" className="mission-mini-card" onClick={()=>onNavigate("concepts")}>
          <span className="mission-card-icon lessons"><BookOpen size={19}/></span>
          <span className="mission-mini-body">
            <small>CONCEPT LIBRARY</small>
            <strong>{snapshot.completedLessons} of {snapshot.lessonCount} lessons</strong>
            <span>Master grammar, reading and Math rules</span>
          </span>
          <ArrowRight size={17} className="mission-mini-arrow"/>
        </button>
      </div>
      <ActivityStrip snapshot={snapshot}/>
    </div>
  );
}
