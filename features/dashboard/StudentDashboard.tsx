"use client";
import {ArrowRight,BookOpen,CalendarDays,ChartNoAxesCombined,ClipboardList,FileCheck2,Target,Timer} from "lucide-react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardStat} from "./components/DashboardStat";
import {DashboardPanel} from "./components/DashboardPanel";
import {DashboardWorkflow} from "./components/DashboardWorkflow";
import {StudentClassroomActions} from "./StudentClassroomActions";
import {StudentResultsPanel} from "./StudentResultsPanel";
import {ScoreChart,TestsTable,MistakeChart} from "@/features/studio/Charts";
import {buildDashboardSnapshot} from "@/lib/domain/dashboard-snapshot";
import {localDateKey} from "@/lib/domain/study";
import {accuracy} from "@/lib/core";
import type {StudioViewProps} from "@/features/studio/useStudioController";

export function StudentDashboard({
  data,navigate,tests,total,gap,current,weakest,totals,completed,accountName,
  recommendation,focusPractice,openClassroom,
}:StudioViewProps){
  const snapshot=buildDashboardSnapshot(data,localDateKey());
  const firstName=(accountName||data.name).trim().split(/\s+/)[0]||"Student";
  const percent=total===null?0:Math.min(100,Math.round((total/data.target)*100));
  const practiceAccuracy=accuracy(data);
  return <div className="dash-page dash-page--student">
    <DashboardHeader tone="student" eyebrow="STUDENT / DIGITAL SAT"
      title={`Make the next score count, ${firstName}.`}
      description="Your personal SAT command center. Every chart, practice result and goal is loaded from your private workspace."
      actions={<>
        <button className="btn primary" type="button" onClick={()=>navigate("practice")}>
          <BookOpen size={17}/> Start practice <ArrowRight size={16}/>
        </button>
        <button className="btn ghost" type="button" onClick={()=>navigate("exams")}>
          <FileCheck2 size={16}/> Continue SAT exams
        </button>
      </>}
      aside={<div className="dash-target">
        <div className="dash-target__circle" style={{"--dash-progress":`${percent}%`} as React.CSSProperties}>
          <div><strong>{total??"—"}</strong><span>Latest SAT score</span></div>
        </div>
        <p>Target <strong>{data.target}</strong> · {gap===null?"Log your first test":`${gap} points to go`}</p>
      </div>}/>
    <div className="dash-stats">
      <DashboardStat tone="lime" icon={<Target size={20}/>} label="Latest total" value={total??"—"}
        detail={total===null?"No scored test yet":"Out of 1600"}/>
      <DashboardStat tone="violet" icon={<BookOpen size={20}/>} label="Reading & Writing" value={current?.rw??"—"}
        detail="Section score / 800"/>
      <DashboardStat tone="blue" icon={<ChartNoAxesCombined size={20}/>} label="Mathematics" value={current?.math??"—"}
        detail="Section score / 800"/>
      <DashboardStat tone="amber" icon={<Timer size={20}/>} label="Practice accuracy" value={practiceAccuracy===null?"—":`${practiceAccuracy}%`}
        detail={`${data.practices.length} completed sessions`}/>
    </div>
    <DashboardPanel title="Your SAT workflow" detail="Three steps to practice, measure progress, and improve your next attempt">
      <DashboardWorkflow steps={[
        {
          id:"practice",title:"Build accuracy with focused practice",
          description:"Choose a Reading & Writing or Math skill and practice at your own pace.",
          context:`${data.practices.length} saved practice session${data.practices.length===1?"":"s"}`,
          actionLabel:"Open practice",onAction:()=>navigate("practice"),
        },
        {
          id:"exam",title:"Measure progress in SAT Exams",
          description:"Start or resume a timed SAT-style exam with your own saved answers.",
          context:"Full-length SAT-style practice",
          actionLabel:"Open SAT Exams",onAction:()=>navigate("exams"),
        },
        {
          id:"review",title:"Review mistakes and plan what comes next",
          description:"Use the Mistake Notebook and your results to choose the next topic to study.",
          context:weakest?`Current focus: ${weakest}`:"A practice result helps identify your next focus",
          actionLabel:"Review mistakes",onAction:()=>navigate("mistakes"),
        },
      ]}/>
    </DashboardPanel>
    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title="Score progression" detail="Results from your saved SAT practice tests"
        action={<button className="btn ghost small" type="button" onClick={()=>navigate("history")}>History <ArrowRight size={15}/></button>}>
        <ScoreChart tests={tests} onAdd={()=>navigate("add-test")}/>
      </DashboardPanel>
      <DashboardPanel title="This week" detail="Your real completed practice time">
        <div className="dash-week" role="img" aria-label={snapshot.week.map(day=>`${day.day}: ${day.minutes} minutes`).join("; ")}>
          {snapshot.week.map(day=><div key={day.day} className="dash-week__day">
            <div className="dash-week__column"><span style={{height:`${day.minutes===0?0:Math.max(5,Math.min(100,day.minutes/Math.max(snapshot.goalMinutes,...snapshot.week.map(v=>v.minutes),1)*100))}%`}}/></div>
            <small>{new Date(day.day+"T12:00:00Z").toLocaleDateString("en",{weekday:"short",timeZone:"UTC"}).slice(0,2)}</small>
          </div>)}
        </div>
        <div className="dash-week__summary"><strong>{snapshot.weekMinutes} min</strong><span>{snapshot.activeDays} active days · Goal {snapshot.goalMinutes} min/day</span></div>
        <button className="btn ghost small" onClick={()=>navigate("calendar")} type="button"><CalendarDays size={15}/> Open study calendar</button>
      </DashboardPanel>
    </div>
    <div className="dash-grid">
      <DashboardPanel title="Next best action" detail="Recommendations based on your saved results">
        <div className="dash-focus"><span className="tag lime">PERSONALIZED</span>
          <h3>{recommendation?.title??"Start with a practice session"}</h3>
          <p>{recommendation?.detail??"A practice session helps reveal which SAT topics deserve your attention."}</p>
          <button type="button" className="btn primary"
            onClick={()=>recommendation?.category&&recommendation.category!=="Full test"
              ?focusPractice(recommendation.category):navigate("practice")}>Practice this skill <ArrowRight size={16}/></button>
        </div>
        <p className="dash-subtext">Current focus: {weakest??"Complete a test to identify a weak area"}.</p>
      </DashboardPanel>
      <DashboardPanel title="Reading & Writing insights" detail="Observed mistakes, not estimated scores">
        <MistakeChart totals={totals??{}}/>
      </DashboardPanel>
    </div>
    <StudentClassroomActions navigate={navigate} openClassroom={openClassroom}/>
    <StudentResultsPanel openClassroom={openClassroom}/>
    <div className="dash-grid">
      <DashboardPanel title="Recent SAT results"
        action={<button type="button" className="btn ghost small" onClick={()=>navigate("add-test")}>Log test <ArrowRight size={15}/></button>}>
        <TestsTable tests={[...tests].reverse().slice(0,4)} compact/>
      </DashboardPanel>
      <DashboardPanel title="Your study plan" detail="Tasks from your private learning workspace">
        <div className="dash-focus">
          <strong>{completed} / {data.tasks.length} tasks completed</strong>
          {snapshot.nextTask?<p>Next: {snapshot.nextTask.title}</p>:<p>No overdue tasks. Plan your next session.</p>}
          <button type="button" className="btn ghost" onClick={()=>navigate("plan")}><ClipboardList size={16}/> Open planner</button>
        </div>
      </DashboardPanel>
    </div>
  </div>;
}
