"use client";
import { showStreaks } from "@/lib/domain/study-options";

import { PracticeEvidence, WeeklyRecap } from "./AcademicProgress";
import { fmt } from "@/lib/client/format";
import { useLearningFeature } from "../useLearningFeature";
import { useStudentTrendWidth } from "./useStudentTrendWidth";
import { useState } from "react";
import {
  ArrowRight, BookOpen, Calculator, ChartNoAxesCombined, CheckCircle2,
  ChevronDown, Clock3, Flame, ListChecks, PieChart, Target, TrendingUp, Trophy,
} from "lucide-react";
import { determineBadges, studyStreak } from "@/lib/academy";
import { studentAnalytics, percent, type AnalyticsRange, type AnalyticsSource, type Counts } from "@/lib/domain/student-analytics";
import type { StudioViewProps } from "../useStudioController";

const dateLabel=(value:string)=>new Date(value.length===10?value+"T12:00:00Z":value).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
const subjectName=(section:"rw"|"math")=>section==="rw"?"Reading & Writing":"Math";
const timeLabel=(seconds:number)=>seconds>=3600?`${Math.floor(seconds/3600)}h ${Math.floor(seconds%3600/60)}m`:seconds>=60?`${Math.floor(seconds/60)} min`:seconds>0?"<1 min":"0 min";
type Point={id:string;date:string;value:number;detail:string};
function TrendChart({points,min,max,suffix,label,ai}:{ai:boolean;points:Point[];min:number;max:number;suffix:string;label:string}){
  const {ref,width}=useStudentTrendWidth(ai,620);
  const right=width-31;
  const x=(i:number)=>points.length===1?width/2+10:53+i*(right-53)/Math.max(1,points.length-1);
  const y=(value:number)=>18+(max-value)/(max-min)*160;
  const ticks=Array.from({length:5},(_,i)=>max-i*(max-min)/4);
  const key=points.map(p=>p.id+":"+p.value+":"+p.date).join("|");
  if(!points.length)return null;
  const axisDate=(date:string)=>width < 300 ? dateLabel(date).replace(/, \d{4}$/,"") : dateLabel(date);
  return <div className="analytics-trend" ref={ref}>
    <svg viewBox={`0 0 ${width} 215`} role="img" aria-label={label}>
      {ticks.map(tick=><g key={tick}><line x1="53" x2={right} y1={y(tick)} y2={y(tick)} className="analytics-trend__grid"/><text x="43" y={y(tick)+4} textAnchor="end">{tick}{suffix}</text></g>)}
      <g key={key} className="analytics-trend__series">
        {points.length>1&&<>
          <path className="analytics-trend__area" d={`M ${x(0)} ${y(min)} L ${points.map((p,i)=>x(i)+" "+y(p.value)).join(" L ")} L ${x(points.length-1)} ${y(min)} Z`}/>
          <polyline className="analytics-trend__line sat-chart-draw" pathLength="100" points={points.map((p,i)=>x(i)+","+y(p.value)).join(" ")}/>
        </>}
        {points.map((p,i)=><circle key={p.id} className="analytics-trend__point sat-chart-point" cx={x(i)} cy={y(p.value)} r="4.5" style={{animationDelay:Math.min(i*55,500)+"ms"}}><title>{dateLabel(p.date)} · {p.value}{suffix} · {p.detail}</title></circle>)}
      </g>
      {points.length===1?<text x={x(0)} y="204" textAnchor="middle">{axisDate(points[0].date)}</text>:<>
        <text x="53" y="204">{axisDate(points[0].date)}</text><text x={right} y="204" textAnchor="end">{axisDate(points.at(-1)!.date)}</text>
      </>}
    </svg>
    <details className="analytics-trend__data"><summary>View chart data <ChevronDown size={15} aria-hidden="true"/></summary>
      <ul>{points.map(p=><li key={p.id}><span>{dateLabel(p.date)} · {p.detail}</span><strong>{p.value}{suffix}</strong></li>)}</ul>
    </details>
  </div>;
}

function AccuracyDonut({counts}:{counts:Counts}){
  const ratio=counts.total?100*counts.correct/counts.total:0;
  const accuracy=percent(counts);
  return <div className="analytics-donut-layout">
    <svg className="analytics-donut" viewBox="0 0 180 180" role="img" aria-label={accuracy===null?"No graded questions yet":`${accuracy}% correct, ${counts.correct} correct and ${counts.total-counts.correct} missed`}>
      <circle cx="90" cy="90" r="69" fill="none" className="analytics-donut__track" strokeWidth="17"/>
      {counts.total>0&&<circle key={counts.correct+":"+counts.total} cx="90" cy="90" r="69" fill="none" className="analytics-donut__arc sat-chart-arc" strokeWidth="17" pathLength="100" strokeDasharray={ratio+" 100"} transform="rotate(-90 90 90)"/>}
      <text className="analytics-donut__number" x="90" y="88" textAnchor="middle">{accuracy===null?"—":accuracy+"%"}</text>
      <text className="analytics-donut__label" x="90" y="108" textAnchor="middle">Accuracy</text>
    </svg>
    <dl className="analytics-donut__legend">
      <div><dt><i data-tone="correct"/>Correct</dt><dd>{fmt(counts.correct)}</dd></div>
      <div><dt><i data-tone="missed"/>Missed or skipped</dt><dd>{fmt(counts.total-counts.correct)}</dd></div>
      <div><dt>Total graded</dt><dd>{fmt(counts.total)}</dd></div>
    </dl>
  </div>;
}

export function InsightsView({accountId,data,focusPractice,navigate,workspaceExperience}:Pick<StudioViewProps,"workspaceExperience"|"accountId"|"data"|"focusPractice"|"navigate">){
  const [range,setRange]=useState<AnalyticsRange>("all");
  const [source,setSource]=useState<AnalyticsSource>("all");
  const [subject,setSubject]=useState<"all"|"rw"|"math">("all");
  const access=useLearningFeature(accountId,"analytics.advanced","&range="+range+"&source="+source);
  if(accountId && !access.result) return access.status;
  const result=access.result?.analytics ?? studentAnalytics(data,range,source);
  const trend=result.sessions.slice(-12).map(s=>({id:s.source+":"+s.id,date:s.date,value:percent(s)??0,detail:(s.source==="practice"?"Practice":"SAT exam")+" · "+s.correct+"/"+s.total}));
  const tests=[...data.tests].filter(t=>Number.isFinite(Date.parse(t.date))&&t.rw>=200&&t.rw<=800&&t.math>=200&&t.math<=800)
    .sort((a,b)=>a.date.localeCompare(b.date)).slice(-12);
  const scores=tests.map(t=>({id:t.id,date:t.date,value:t.rw+t.math,detail:"Entered · "+(t.source||"SAT")+" · Reading & Writing "+t.rw+" · Math "+t.math}));
  const badges=determineBadges(data);
  const streak=studyStreak(data);
  const accuracy=percent(result.overall);
  const latest=trend.at(-1);

  const visibleTopics=result.topics.filter(topic=>subject==="all"||topic.section===subject);
  const practiceTopic=(category:string,section:"rw"|"math")=>focusPractice(category,8,false,{section,difficulty:"all"});

  return <div className="student-analytics">
    <header className="analytics-header"><div><h2>Performance analytics</h2><p>Understand your progress, strengths and areas to improve.</p></div>
      <button type="button" className="btn primary" onClick={()=>navigate("history")}>Score Progress <ArrowRight size={16} aria-hidden="true"/></button>
    </header>
    {access.result && <WeeklyRecap progress={access.result.progress} focusPractice={focusPractice} navigate={navigate} workspaceExperience={workspaceExperience}/>}
    <section className="analytics-controls" aria-label="Analytics filters">
      <div className="analytics-segment" role="group" aria-label="Activity date range">
        {([{id:"7",label:"7 days"},{id:"30",label:"30 days"},{id:"all",label:"All time"}] as const).map(item=><button key={item.id} type="button" aria-pressed={range===item.id} onClick={()=>setRange(item.id)}>{item.label}</button>)}
      </div>
      <label className="analytics-source"><span>Activity</span><span><select aria-label="Activity source" value={source} onChange={event=>setSource(event.target.value as AnalyticsSource)}><option value="all">Practice & exams</option><option value="practice">Practice only</option><option value="sat-exam">SAT exams only</option></select><ChevronDown size={15} aria-hidden="true"/></span></label>
    </section>
    <section className="analytics-metrics" aria-label="Performance summary">
      {[
        {label:"Questions graded",value:fmt(result.overall.total),detail:"Includes missed and skipped",Icon:ListChecks,tone:"blue"},
        {label:"Overall accuracy",value:accuracy===null?"—":accuracy+"%",detail:fmt(result.overall.correct)+(result.overall.correct===1?" correct answer":" correct answers"),Icon:Target,tone:"teal"},
        {label:"Completed sessions",value:fmt(result.sessions.length),detail:"Graded practice and exams",Icon:CheckCircle2,tone:"violet"},
        {label:"Answering time",value:timeLabel(result.seconds),detail:"Recorded session durations",Icon:Clock3,tone:"amber"},
      ].map(({label,value,detail,Icon,tone})=><article key={label} className="card analytics-metric" data-tone={tone}><span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></span><div><span>{label}</span><strong>{value}</strong><small>{detail}</small></div></article>)}
    </section>
    {!result.sessions.length&&<p className="analytics-empty-banner"><ListChecks size={18} aria-hidden="true"/> No completed results in this selection. {range==="all"&&source==="all"?<button className="btn ghost small" onClick={()=>navigate("practice")}>Start practice <ArrowRight size={14}/></button>:<button className="btn ghost small" onClick={()=>{setRange("all");setSource("all");}}>Show all activity</button>}</p>}
    {result.sessions.length > 0 && <>
    <div className="analytics-chart-grid">
      <section className="card analytics-card" aria-label="Accuracy trend">
        <div className="analytics-card-heading"><span className="analytics-icon"><ChartNoAxesCombined size={21} aria-hidden="true"/></span><div><h3>Accuracy trend</h3><p>Latest 12 sessions, equally spaced. Content and difficulty vary.</p></div></div>
        {trend.length>0?<><div className="analytics-trend__summary"><strong>{latest!.value}%</strong><span>Latest session</span><span>{latest!.detail}</span></div>
          <TrendChart ai={workspaceExperience === "ai"} points={trend} min={0} max={100} suffix="%" label="Line chart of completed session accuracy"/></>:<div className="analytics-chart-empty"><ChartNoAxesCombined size={32}/><p>Complete a session to begin your accuracy history.</p></div>}
      </section>
      <section className="card analytics-card" aria-label="Question accuracy"><div className="analytics-card-heading"><span className="analytics-icon"><PieChart size={21} aria-hidden="true"/></span><div><h3>Question accuracy</h3><p>All graded questions in this selection</p></div></div><AccuracyDonut counts={result.overall}/></section>
    </div>
    <section className="card analytics-card" aria-label="Subject performance">
      <div className="analytics-card-heading"><span className="analytics-icon"><BookOpen size={21} aria-hidden="true"/></span><div><h3>Subject performance</h3><p>Compare Reading & Writing and Math accuracy</p></div></div>
      <div className="analytics-subjects">{(["rw","math"] as const).map(section=>{
        const stat=result.subjects[section],value=percent(stat),Icon=section==="rw"?BookOpen:Calculator;
        return <div className="analytics-subject" data-subject={section} key={section}>
          <div><span className="analytics-icon"><Icon size={21} aria-hidden="true"/></span><h4>{subjectName(section)}</h4><strong>{value===null?"—":value+"%"}</strong></div>
          <progress value={value??0} max={100} aria-label={subjectName(section)+" accuracy"}/><p>{stat.total?fmt(stat.correct)+" / "+fmt(stat.total)+" correct":"No graded subject data"}</p>
        </div>;
      })}</div>
      {result.unclassified>0&&<p className="analytics-note">{fmt(result.unclassified)} legacy graded questions have no reliable subject breakdown; included in overall totals only.</p>}
    </section>
    </>}
    {access.result && <PracticeEvidence progress={access.result.progress} practice={source!=="sat-exam"}/>}
    <div className="analytics-detail-grid">
      <section className="card analytics-card" aria-label="Accuracy by SAT topic">
        <div className="analytics-card-heading"><span className="analytics-icon"><ListChecks size={21} aria-hidden="true"/></span><div><h3>Accuracy by SAT topic</h3><p>Observed results, not predicted mastery</p></div></div>
        <div className="analytics-segment analytics-topic-filter" role="group" aria-label="Topic subject">
          {([{id:"all",label:"All topics"},{id:"rw",label:"Reading & Writing"},{id:"math",label:"Math"}] as const).map(item=><button type="button" key={item.id} aria-pressed={subject===item.id} onClick={()=>setSubject(item.id)}>{item.label}</button>)}
        </div>
        <div className="analytics-topics">{visibleTopics.map(topic=>{
          const value=percent(topic);return <article className="analytics-topic" key={topic.category}>
            <div><strong>{topic.category}</strong><span>{value===null?"Not tested":value+"%"}</span></div>
            <progress max={100} value={value??0} aria-label={topic.category+" accuracy"}/>
            <footer><small>{topic.total?fmt(topic.correct)+" / "+fmt(topic.total)+" correct":"No results yet"}</small><button className="btn ghost small" onClick={()=>practiceTopic(topic.category,topic.section)}>Practice topic <ArrowRight size={14} aria-hidden="true"/></button></footer>
          </article>;
        })}</div>
      </section>
      <aside className="analytics-aside">
        <section className="card analytics-card" aria-label="Recommended focus">
          <div className="analytics-card-heading"><span className="analytics-icon"><Target size={21}/></span><div><h3>Focus next</h3><p>Lowest observed accuracy with at least 2 graded questions</p></div></div>
          {result.priority.length?result.priority.map(topic=><button type="button" className="analytics-focus" key={topic.category} onClick={()=>practiceTopic(topic.category,topic.section)}><div><strong>{topic.category}</strong><small>{fmt(topic.total-topic.correct)} missed / {fmt(topic.total)} graded</small></div><span>{percent(topic)}%</span><ArrowRight size={16} aria-hidden="true"/></button>):<p className="analytics-note">More completed questions will reveal useful focus areas.</p>}
          <button type="button" className="btn secondary analytics-wide" onClick={()=>navigate("mistakes")}>Open Mistake-to-Mastery <ArrowRight size={16}/></button>
        </section>
        <section className="card analytics-card" aria-label="Study consistency and achievements"><div className="analytics-card-heading"><span className="analytics-icon"><Flame size={21}/></span><div><h3>Study consistency</h3><p>All-time study activity</p></div></div>
          {showStreaks(data.studyOptions) && <div className="analytics-streak"><strong>{streak}</strong><span>day{streak===1?"":"s"} study streak</span></div>}
          <details className="analytics-achievements"><summary><Trophy size={17}/> Achievements <span>{badges.filter(b=>b.earned).length}/{badges.length}</span><ChevronDown size={15}/></summary><ul>{badges.map(b=><li key={b.label}><Trophy size={15} className={b.earned?"earned":""}/><div><strong>{b.label}</strong><small>{b.earned?"Earned":b.detail}</small></div></li>)}</ul></details>
        </section>
      </aside>
    </div>
    <section className="card analytics-card analytics-score" aria-label="Logged SAT score history">
      <div className="analytics-card-heading"><span className="analytics-icon"><TrendingUp size={21}/></span><div><h3>Logged SAT score history</h3><p>Latest 12 recorded scores · independent of activity filters</p></div><button type="button" className="btn secondary" onClick={()=>navigate("add-test")}>Log a score <ArrowRight size={15}/></button></div>
      {scores.length?<><div className="analytics-trend__summary"><strong>{scores.at(-1)!.value}</strong><span>Latest logged score</span></div><TrendChart ai={workspaceExperience === "ai"} points={scores} min={400} max={1600} suffix="" label="Line chart of logged SAT scores"/></>:<div className="analytics-chart-empty"><TrendingUp size={32}/><p>Log a scored practice test to build your score history.</p></div>}
      <p className="analytics-note">Question accuracy is not a scaled SAT score. Scores are taken from your logged test results, not estimated from simulator or practice accuracy.</p>
    </section>
  </div>;
}
