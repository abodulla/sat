"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useLearningFeature } from "../useLearningFeature";
import { useState } from "react";
import {
  ArrowRight, BookOpen, Calculator, ChartNoAxesCombined, CheckCircle2,
  ChevronDown, Clock3, Flame, ListChecks, PieChart, Target, TrendingUp, Trophy,
} from "lucide-react";
import { determineBadges, studyStreak } from "@/lib/academy";
import { studentAnalytics, percent, type AnalyticsRange, type AnalyticsSource, type Counts } from "@/lib/domain/student-analytics";
import type { StudioViewProps } from "../useStudioController";

const fmt=(n:number)=>n.toLocaleString("en-US");
const dateLabel=(value:string)=>new Date(value.length===10?value+"T12:00:00Z":value).toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});
const subjectName=(section:"rw"|"math")=>section==="rw"?"Reading & Writing":"Math";
const timeLabel=(seconds:number)=>seconds>=3600?`${Math.floor(seconds/3600)}h ${Math.floor(seconds%3600/60)}m`:seconds>=60?`${Math.floor(seconds/60)} min`:seconds>0?"<1 min":"0 min";
type Point={id:string;date:string;value:number;detail:string};
function TrendChart({points,min,max,suffix,label}:{points:Point[];min:number;max:number;suffix:string;label:string}){
  const { t: ui } = useInterfaceLanguage();
  const x=(i:number)=>points.length===1?320:53+i*536/Math.max(1,points.length-1);
  const y=(value:number)=>18+(max-value)/(max-min)*160;
  const ticks=Array.from({length:5},(_,i)=>max-i*(max-min)/4);
  const key=points.map(p=>p.id+":"+p.value+":"+p.date).join("|");
  if(!points.length)return null;
  return <div className="analytics-trend">
    <svg viewBox="0 0 620 215" role="img" aria-label={label}>
      {ticks.map(tick=><g key={tick}><line x1="53" x2="589" y1={y(tick)} y2={y(tick)} className="analytics-trend__grid"/><text x="43" y={y(tick)+4} textAnchor="end">{tick}{suffix}</text></g>)}
      <g key={key} className="analytics-trend__series">
        {points.length>1&&<>
          <path className="analytics-trend__area" d={`M ${x(0)} ${y(min)} L ${points.map((p,i)=>x(i)+" "+y(p.value)).join(" L ")} L ${x(points.length-1)} ${y(min)} Z`}/>
          <polyline className="analytics-trend__line sat-chart-draw" pathLength="100" points={points.map((p,i)=>x(i)+","+y(p.value)).join(" ")}/>
        </>}
        {points.map((p,i)=><circle key={p.id} className="analytics-trend__point sat-chart-point" cx={x(i)} cy={y(p.value)} r="4.5" style={{animationDelay:Math.min(i*55,500)+"ms"}}><title>{dateLabel(p.date)} · {p.value}{suffix} · {p.detail}</title></circle>)}
      </g>
      {points.length===1?<text x={x(0)} y="204" textAnchor="middle">{dateLabel(points[0].date)}</text>:<>
        <text x="53" y="204">{dateLabel(points[0].date)}</text><text x="589" y="204" textAnchor="end">{dateLabel(points.at(-1)!.date)}</text>
      </>}
    </svg>
    <details className="analytics-trend__data"><summary>{ui("View chart data")} <ChevronDown size={15} aria-hidden="true"/></summary>
      <ul>{points.map(p=><li key={p.id}><span>{dateLabel(p.date)} · {p.detail}</span><strong>{p.value}{suffix}</strong></li>)}</ul>
    </details>
  </div>;
}

function AccuracyDonut({counts}:{counts:Counts}){
  const { t: ui } = useInterfaceLanguage();
  const ratio=counts.total?100*counts.correct/counts.total:0;
  const accuracy=percent(counts);
  return <div className="analytics-donut-layout">
    <svg className="analytics-donut" viewBox="0 0 180 180" role="img" aria-label={accuracy===null?ui("No graded questions yet"):`${accuracy}% correct, ${counts.correct} correct and ${counts.total-counts.correct} missed`}>
      <circle cx="90" cy="90" r="69" fill="none" className="analytics-donut__track" strokeWidth="17"/>
      {counts.total>0&&<circle key={counts.correct+":"+counts.total} cx="90" cy="90" r="69" fill="none" className="analytics-donut__arc sat-chart-arc" strokeWidth="17" pathLength="100" strokeDasharray={ratio+" 100"} transform="rotate(-90 90 90)"/>}
      <text className="analytics-donut__number" x="90" y="88" textAnchor="middle">{accuracy===null?"—":accuracy+"%"}</text>
      <text className="analytics-donut__label" x="90" y="108" textAnchor="middle">{ui("Accuracy")}</text>
    </svg>
    <dl className="analytics-donut__legend">
      <div><dt><i data-tone="correct"/>{ui("Correct")}</dt><dd>{fmt(counts.correct)}</dd></div>
      <div><dt><i data-tone="missed"/>{ui("Missed or skipped")}</dt><dd>{fmt(counts.total-counts.correct)}</dd></div>
      <div><dt>{ui("Total graded")}</dt><dd>{fmt(counts.total)}</dd></div>
    </dl>
  </div>;
}

export function InsightsView({accountId,data,focusPractice,navigate}:Pick<StudioViewProps,"accountId"|"data"|"focusPractice"|"navigate">){
  const { t: ui } = useInterfaceLanguage();
  const [range,setRange]=useState<AnalyticsRange>("all");
  const [source,setSource]=useState<AnalyticsSource>("all");
  const [subject,setSubject]=useState<"all"|"rw"|"math">("all");
  const access=useLearningFeature(accountId,"analytics.advanced","&range="+range+"&source="+source);
  if(accountId && !access.result) return access.status;
  const result=access.result?.analytics ?? studentAnalytics(data,range,source);
  const trend=result.sessions.slice(-12).map(s=>({id:s.source+":"+s.id,date:s.date,value:percent(s)??0,detail:(s.source==="practice"?"Practice":"SAT exam")+" · "+s.correct+"/"+s.total}));
  const tests=[...data.tests].filter(t=>Number.isFinite(Date.parse(t.date))&&t.rw>=200&&t.rw<=800&&t.math>=200&&t.math<=800)
    .sort((a,b)=>a.date.localeCompare(b.date)).slice(-12);
  const scores=tests.map(t=>({id:t.id,date:t.date,value:t.rw+t.math,detail:"Logged SAT score"}));
  const badges=determineBadges(data);
  const streak=studyStreak(data);
  const accuracy=percent(result.overall);
  const latest=trend.at(-1);
  const delta=trend.length>=2?latest!.value-trend[0].value:null;
  const visibleTopics=result.topics.filter(topic=>subject==="all"||topic.section===subject);
  const practiceTopic=(category:string,section:"rw"|"math")=>focusPractice(category,8,false,{section,difficulty:"all"});

  return <div className="student-analytics">
    <header className="analytics-header"><div><h2>{ui("Performance analytics")}</h2><p>{ui("Understand your progress, strengths and areas to improve.")}</p></div>
      <button type="button" className="btn primary" onClick={()=>navigate("history")}>{ui("Score Progress")} <ArrowRight size={16} aria-hidden="true"/></button>
    </header>
    <section className="analytics-controls" aria-label={ui("Analytics filters")}>
      <div className="analytics-segment" role="group" aria-label={ui("Activity date range")}>
        {([{id:"7",label:"7 days"},{id:"30",label:"30 days"},{id:"all",label:"All time"}] as const).map(item=><button key={item.id} type="button" aria-pressed={range===item.id} onClick={()=>setRange(item.id)}>{ui(item.label)}</button>)}
      </div>
      <label className="analytics-source"><span>{ui("Activity")}</span><span><select aria-label={ui("Activity source")} value={source} onChange={event=>setSource(event.target.value as AnalyticsSource)}><option value="all">{ui("Practice & exams")}</option><option value="practice">{ui("Practice only")}</option><option value="sat-exam">{ui("SAT exams only")}</option></select><ChevronDown size={15} aria-hidden="true"/></span></label>
    </section>
    <section className="analytics-metrics" aria-label={ui("Performance summary")}>
      {[
        {label:"Questions graded",value:fmt(result.overall.total),detail:"Includes missed and skipped",Icon:ListChecks,tone:"blue"},
        {label:"Overall accuracy",value:accuracy===null?"—":accuracy+"%",detail:fmt(result.overall.correct)+" correct answers",Icon:Target,tone:"teal"},
        {label:"Completed sessions",value:fmt(result.sessions.length),detail:"Graded practice and exams",Icon:CheckCircle2,tone:"violet"},
        {label:"Answering time",value:timeLabel(result.seconds),detail:"Recorded session durations",Icon:Clock3,tone:"amber"},
      ].map(({label,value,detail,Icon,tone})=><article key={label} className="card analytics-metric" data-tone={tone}><span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></span><div><span>{ui(label)}</span><strong>{value}</strong><small>{ui(detail)}</small></div></article>)}
    </section>
    {!result.sessions.length&&<p className="analytics-empty-banner"><ListChecks size={18} aria-hidden="true"/> {ui("No completed results in this selection.")} {range==="all"&&source==="all"?<button className="btn ghost small" onClick={()=>navigate("practice")}>{ui("Start practice")} <ArrowRight size={14}/></button>:<button className="btn ghost small" onClick={()=>{setRange("all");setSource("all");}}>{ui("Show all activity")}</button>}</p>}
    {result.sessions.length > 0 && <>
    <div className="analytics-chart-grid">
      <section className="card analytics-card" aria-label={ui("Accuracy trend")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><ChartNoAxesCombined size={21} aria-hidden="true"/></span><div><h3>{ui("Accuracy trend")}</h3><p>{ui("Latest 12 completed sessions in this selection")}</p></div></div>
        {trend.length>0?<><div className="analytics-trend__summary"><strong>{latest!.value}%</strong><span>{ui("Latest session")}</span>{delta!==null&&<span className="analytics-delta" data-positive={delta>=0}>{delta>0?"+":""}{delta} {ui("pp since first shown")}</span>}</div>
          <TrendChart points={trend} min={0} max={100} suffix="%" label="Line chart of completed session accuracy"/></>:<div className="analytics-chart-empty"><ChartNoAxesCombined size={32}/><p>{ui("Complete a session to begin your accuracy history.")}</p></div>}
      </section>
      <section className="card analytics-card" aria-label={ui("Question accuracy")}><div className="analytics-card-heading"><span className="analytics-icon"><PieChart size={21} aria-hidden="true"/></span><div><h3>{ui("Question accuracy")}</h3><p>{ui("All graded questions in this selection")}</p></div></div><AccuracyDonut counts={result.overall}/></section>
    </div>
    <section className="card analytics-card" aria-label={ui("Subject performance")}>
      <div className="analytics-card-heading"><span className="analytics-icon"><BookOpen size={21} aria-hidden="true"/></span><div><h3>{ui("Subject performance")}</h3><p>{ui("Compare Reading & Writing and Math accuracy")}</p></div></div>
      <div className="analytics-subjects">{(["rw","math"] as const).map(section=>{
        const stat=result.subjects[section],value=percent(stat),Icon=section==="rw"?BookOpen:Calculator;
        return <div className="analytics-subject" data-subject={section} key={section}>
          <div><span className="analytics-icon"><Icon size={21} aria-hidden="true"/></span><h4>{subjectName(section)}</h4><strong>{value===null?"—":value+"%"}</strong></div>
          <progress value={value??0} max={100} aria-label={subjectName(section)+" accuracy"}/><p>{stat.total?fmt(stat.correct)+" / "+fmt(stat.total)+" correct":ui("No graded subject data")}</p>
        </div>;
      })}</div>
      {result.unclassified>0&&<p className="analytics-note">{fmt(result.unclassified)} {ui("legacy graded questions have no reliable subject breakdown; included in overall totals only.")}</p>}
    </section>
    </>}
    <div className="analytics-detail-grid">
      <section className="card analytics-card" aria-label={ui("Accuracy by SAT topic")}>
        <div className="analytics-card-heading"><span className="analytics-icon"><ListChecks size={21} aria-hidden="true"/></span><div><h3>{ui("Accuracy by SAT topic")}</h3><p>{ui("Observed results, not predicted mastery")}</p></div></div>
        <div className="analytics-segment analytics-topic-filter" role="group" aria-label={ui("Topic subject")}>
          {([{id:"all",label:"All topics"},{id:"rw",label:"Reading & Writing"},{id:"math",label:"Math"}] as const).map(item=><button type="button" key={item.id} aria-pressed={subject===item.id} onClick={()=>setSubject(item.id)}>{ui(item.label)}</button>)}
        </div>
        <div className="analytics-topics">{visibleTopics.map(topic=>{
          const value=percent(topic);return <article className="analytics-topic" key={topic.category}>
            <div><strong>{topic.category}</strong><span>{value===null?ui("Not tested"):value+"%"}</span></div>
            <progress max={100} value={value??0} aria-label={topic.category+" accuracy"}/>
            <footer><small>{topic.total?fmt(topic.correct)+" / "+fmt(topic.total)+" correct":ui("No results yet")}</small><button className="btn ghost small" onClick={()=>practiceTopic(topic.category,topic.section)}>{ui("Practice topic")} <ArrowRight size={14} aria-hidden="true"/></button></footer>
          </article>;
        })}</div>
      </section>
      <aside className="analytics-aside">
        <section className="card analytics-card" aria-label={ui("Recommended focus")}>
          <div className="analytics-card-heading"><span className="analytics-icon"><Target size={21}/></span><div><h3>{ui("Focus next")}</h3><p>{ui("Lowest observed accuracy with at least 2 graded questions")}</p></div></div>
          {result.priority.length?result.priority.map(topic=><button type="button" className="analytics-focus" key={topic.category} onClick={()=>practiceTopic(topic.category,topic.section)}><div><strong>{topic.category}</strong><small>{fmt(topic.total-topic.correct)} {ui("missed /")} {fmt(topic.total)} {ui("graded")}</small></div><span>{percent(topic)}%</span><ArrowRight size={16} aria-hidden="true"/></button>):<p className="analytics-note">{ui("More completed questions will reveal useful focus areas.")}</p>}
          <button type="button" className="btn secondary analytics-wide" onClick={()=>navigate("mistakes")}>{ui("Open Mistake-to-Mastery")} <ArrowRight size={16}/></button>
        </section>
        <section className="card analytics-card" aria-label={ui("Study consistency and achievements")}><div className="analytics-card-heading"><span className="analytics-icon"><Flame size={21}/></span><div><h3>{ui("Study consistency")}</h3><p>{ui("All-time study activity")}</p></div></div>
          <div className="analytics-streak"><strong>{streak}</strong><span>{ui("day")}{streak===1?"":ui("s")} {ui("study streak")}</span></div>
          <details className="analytics-achievements"><summary><Trophy size={17}/> {ui("Achievements")} <span>{badges.filter(b=>b.earned).length}/{badges.length}</span><ChevronDown size={15}/></summary><ul>{badges.map(b=><li key={b.label}><Trophy size={15} className={b.earned?"earned":""}/><div><strong>{ui(b.label)}</strong><small>{b.earned?ui("Earned"):b.detail}</small></div></li>)}</ul></details>
        </section>
      </aside>
    </div>
    <section className="card analytics-card analytics-score" aria-label={ui("Logged SAT score history")}>
      <div className="analytics-card-heading"><span className="analytics-icon"><TrendingUp size={21}/></span><div><h3>{ui("Logged SAT score history")}</h3><p>{ui("Latest 12 recorded scores · independent of activity filters")}</p></div><button type="button" className="btn secondary" onClick={()=>navigate("add-test")}>{ui("Log a score")} <ArrowRight size={15}/></button></div>
      {scores.length?<><div className="analytics-trend__summary"><strong>{scores.at(-1)!.value}</strong><span>{ui("Latest logged score")}</span></div><TrendChart points={scores} min={400} max={1600} suffix="" label="Line chart of logged SAT scores"/></>:<div className="analytics-chart-empty"><TrendingUp size={32}/><p>{ui("Log a scored practice test to build your score history.")}</p></div>}
      <p className="analytics-note">{ui("Question accuracy is not a scaled SAT score. Scores are taken from your logged test results, not estimated from simulator or practice accuracy.")}</p>
    </section>
  </div>;
}
