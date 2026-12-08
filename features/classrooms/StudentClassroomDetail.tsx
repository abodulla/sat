"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, Bell, BookOpen, CalendarDays, CheckCircle2, ChevronLeft,
  ClipboardList, Clock3, FileText, GraduationCap, Play, RefreshCw,
  Search, ShieldCheck, Trophy,
} from "lucide-react";
import { fmtDate } from "@/features/academy/shared";
import { ClassroomAnnouncements } from "./ClassroomAnnouncements";
import { ClassroomAttendance } from "./ClassroomAttendance";
import { ClassroomCalendar } from "./ClassroomCalendar";
import { ClassroomFiles } from "./ClassroomFiles";
import { ClassroomRubrics } from "./ClassroomRubrics";
import type { ActivitySummary, ClassroomSection, RoomDetail, StudentSubmission } from "./types";

type Tab = "assignments" | "updates" | "calendar" | "resources" | "progress";
type Props = {
  room: RoomDetail;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onToast: (message: string, error?: boolean) => void;
  onStart: (item: ActivitySummary) => void;
  review: StudentSubmission | null;
  onReview: (item: StudentSubmission | null) => void;
  busy: boolean;
  leaderboardOptIn: boolean;
  setLeaderboardOptIn: (value: boolean) => void;
  alias: string;
  setAlias: (value: string) => void;
  focusAssignmentId?: string;
  focusSection?: ClassroomSection;
};
type Status = "all" | "open" | "submitted" | "closed";

const TABS: readonly {id: Tab;label:string;icon: typeof BookOpen}[] = [
  {id:"assignments",label:"Assignments",icon:ClipboardList},
  {id:"updates",label:"Announcements",icon:Bell},
  {id:"calendar",label:"Class calendar",icon:CalendarDays},
  {id:"resources",label:"Resources",icon:FileText},
  {id:"progress",label:"My progress",icon:GraduationCap},
];

function hasExpired(date: string | null): boolean {
  const deadline = Date.parse(date ?? "");
  return Number.isFinite(deadline) && Date.now() > deadline;
}
function dueLabel(value:string|null):string {
  return value ? `Due ${fmtDate(value)}` : "No deadline";
}

export function StudentClassroomDetail({
  room, onBack, onRefresh, onToast, onStart, review, onReview,
  busy, leaderboardOptIn, setLeaderboardOptIn, alias, setAlias,
  focusAssignmentId, focusSection,
}: Props) {
  const [tab, setTab] = useState<Tab>("assignments");
  const [status, setStatus] = useState<Status>("all");
  const [query, setQuery] = useState("");
  const submissions = useMemo(() =>
    new Map(room.submissions.map(item => [item.assignmentId, item])), [room.submissions]);
  const completed = room.assignments.filter(item => submissions.has(item.id)).length;
  const open = room.assignments.filter(item =>
    !submissions.has(item.id) && !hasExpired(item.dueAt));
  const next = [...open].filter(item=>item.dueAt)
    .sort((a,b)=>Date.parse(a.dueAt??"")-Date.parse(b.dueAt??""))[0];
  const filtered = room.assignments.filter(item=>{
    const submitted = submissions.has(item.id);
    const expired = hasExpired(item.dueAt);
    if(status==="open" && (submitted || expired))return false;
    if(status==="submitted" && !submitted)return false;
    if(status==="closed" && (submitted || !expired))return false;
    return [item.title,item.description,item.kind,item.section].join(" ")
      .toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  });

  useEffect(()=>{
    if (focusAssignmentId) {
      setTab("assignments");
      const submission=room.submissions.find(item=>item.assignmentId===focusAssignmentId);
      if(submission)onReview(submission);
      const frame=requestAnimationFrame(()=>
        document.getElementById("student-classroom-activity-"+focusAssignmentId)
          ?.scrollIntoView({block:"center",behavior:"smooth"}));
      return()=>cancelAnimationFrame(frame);
    }
    if(focusSection==="calendar")setTab("calendar");
    else if(focusSection==="resources")setTab("resources");
    else if(focusSection==="feedback"||focusSection==="analytics")setTab("progress");
  },[room.id,focusAssignmentId,focusSection]);

  useEffect(() => {
    if (review && tab === "assignments") {
      document.getElementById("student-classroom-review")?.scrollIntoView({block: "start"});
    }
  }, [review?.id, tab]);

  function selectTab(target:Tab){
    setTab(target);
    if(target!=="assignments")onReview(null);
  }
  async function refresh(){
    try{await onRefresh();onToast("Classroom is up to date.");}
    catch(error){onToast(error instanceof Error?error.message:"Could not refresh classroom.",true);}
  }

  return <div className="student-classroom-detail">
    <div className="student-classroom-backline">
      <button type="button" className="btn ghost" onClick={onBack}>
        <ChevronLeft size={16}/> All classrooms
      </button>
      <button type="button" className="btn secondary" disabled={busy}
        onClick={()=>void refresh()}><RefreshCw size={16}/> Refresh</button>
    </div>
    <header className="student-classroom-hero room-masthead student-room-masthead"><div>
      <span className="teaching-kicker"><GraduationCap size={16}/> Student classroom</span>
      <h2>{room.name}</h2>
      {room.description && <p>{room.description}</p>}
      <div className="student-classroom-hero__teacher">
        <span className="student-classroom-hero__avatar" aria-hidden="true">
          {room.teacherName.slice(0,2).toUpperCase()}
        </span>
        <div><span>Instructor</span><strong>{room.teacherName}</strong></div>
        <span className="student-classroom-hero__verified"><ShieldCheck size={15}/> Approved member</span>
      </div>
    </div></header>

    <div className="class-summary" aria-label="Your classroom activity">
      {[{label: "Ready to work on", value: open.length, Icon: ClipboardList},
        {label: "Completed", value: completed, Icon: CheckCircle2},
        {label: "Shared resources", value: (room.files ?? []).length, Icon: FileText}].map(({label, value, Icon}) =>
          <div key={label}><span className="class-stat-icon"><Icon size={20}/></span><div><span>{label}</span><strong>{value}</strong></div></div>)}
    </div>

    {next && <section className="student-classroom-next" aria-label="Next assignment">
      <div>
        <span className="hybrid-classroom-eyebrow"><Clock3 size={14}/> NEXT DEADLINE</span>
        <strong>{next.title}</strong>
        <p>{dueLabel(next.dueAt)} · {next.count} questions · {next.durationMinutes} min</p>
      </div>
      <button type="button" className="btn primary" disabled={busy}
        onClick={()=>onStart(next)}><Play size={16}/> Start assignment</button>
    </section>}

    <nav className="student-classroom-tabs" aria-label="Student classroom sections">
      {TABS.map(item=>{
        const Icon=item.icon;
        return <button type="button" key={item.id} onClick={()=>selectTab(item.id)}
          aria-current={tab===item.id?"page":undefined}
          className={tab===item.id?"is-active":""}>
          <Icon size={17} aria-hidden="true"/>{item.label}
          {item.id==="assignments"&&open.length>0&&<small>{open.length}</small>}
        </button>;
      })}
    </nav>

    {tab==="assignments"&&<section className="student-classroom-panel" aria-labelledby="student-classroom-assignment-heading">
      <div className="student-classroom-panel__head">
        <div><span className="hybrid-classroom-eyebrow">ASSIGNED WORK</span>
          <h3 id="student-classroom-assignment-heading">Assignments & quizzes</h3>
          <p>Start work, check due dates and review grades from submitted activities.</p></div>
        <label className="hybrid-classroom-search">
          <Search size={17} aria-hidden="true"/>
          <span className="sr-only">Search assigned work</span>
          <input type="search" placeholder="Find an activity" value={query}
            onChange={event=>setQuery(event.target.value)}/>
        </label>
      </div>
      <div className="student-classroom-filters" role="group" aria-label="Filter your assignments">
        {([["all","All"],["open","To do"],["submitted","Submitted"],["closed","Past deadline"]] as const)
          .map(([value,label])=><button key={value} type="button" aria-pressed={status===value}
            className={status===value?"is-active":""} onClick={()=>setStatus(value)}>{label}</button>)}
      </div>
      {filtered.length ? <div className="student-classroom-assignment-grid">
        {filtered.map(activity=>{
          const submission=submissions.get(activity.id);
          const expired=hasExpired(activity.dueAt);
          return <article className="student-classroom-assignment" key={activity.id}
            id={"student-classroom-activity-"+activity.id}>
            <div className="student-classroom-assignment__head">
              <span className="student-classroom-pill">{activity.kind}</span>
              <span className={`student-classroom-pill ${submission?"is-done":expired?"is-closed":"is-open"}`}>
                {submission?<><CheckCircle2 size={14}/> Submitted</>:
                  expired?<><Clock3 size={14}/> Closed</>:<><Clock3 size={14}/> To do</>}
              </span>
            </div>
            <h4>{activity.title}</h4>
            <p>{activity.description || "SAT practice assigned by your instructor."}</p>
            <div className="student-classroom-assignment__meta">
              <span><BookOpen size={14}/> {activity.count} questions</span>
              <span><Clock3 size={14}/> {activity.durationMinutes} min</span>
              <span><CalendarDays size={14}/> {dueLabel(activity.dueAt)}</span>
            </div>
            {submission ? <div className="student-classroom-assignment__footer">
              <span className="student-classroom-score">
                {submission.correct}/{submission.total} correct
              </span>
              <button className="btn secondary" type="button" onClick={()=>onReview(submission)}>
                Review answers{(submission.teacherFeedback||submission.teacherRubric)?" & feedback":""}
                <ArrowRight size={15}/>
              </button>
            </div> : expired ? <p className="student-classroom-closed-note">
              The submission deadline has passed. Contact your instructor for help.
            </p> : <button type="button" className="btn primary" disabled={busy}
              onClick={()=>onStart(activity)}><Play size={15}/> Start {activity.kind}</button>}
          </article>;
        })}
      </div>:<div className="student-classroom-tab-empty">
        <ClipboardList size={25}/><strong>No matching assignments</strong>
        <p>{query||status!=="all"?"Change your search or status filter.":"Your instructor has not published any activities yet."}</p>
        {(query||status!=="all")&&<button type="button" className="btn ghost small"
          onClick={()=>{setQuery("");setStatus("all");}}>Clear filters</button>}
      </div>}
      {review&&<section id="student-classroom-review" className="student-classroom-review"
        aria-labelledby="student-classroom-review-title">
        <div className="student-classroom-review__heading">
          <div><span className="hybrid-classroom-eyebrow">PRIVATE SUBMISSION REVIEW</span>
            <h3 id="student-classroom-review-title">Your answer review</h3></div>
          <button type="button" className="btn ghost" onClick={()=>onReview(null)}>Close review</button>
        </div>
        <strong className="student-classroom-review__score">{review.correct}/{review.total} correct</strong>
        {review.review.map((item,index)=><article key={index} className="student-classroom-review__question">
          <span className={item.isCorrect?"student-classroom-pill is-done":"student-classroom-pill is-open"}>
            {item.isCorrect?"Correct":"Review"} · {item.category}
          </span>
          <h4>{item.prompt}</h4>
          <p>Your answer: {item.selected===-1?"Unanswered":item.options[item.selected]??"Unanswered"}</p>
          <p>Correct answer: {item.options[item.correct]??"Not available"}</p>
          <p className="student-classroom-review__explanation">{item.explanation}</p>
        </article>)}
        {review.teacherFeedback&&<div className="student-classroom-review__feedback">
          <strong>Instructor feedback</strong><p>{review.teacherFeedback}</p>
        </div>}
        {review.teacherRubric?.comment&&<div className="student-classroom-review__feedback">
          <strong>Instructor rubric comments</strong><p>{review.teacherRubric.comment}</p>
        </div>}
      </section>}
    </section>}

    {tab==="updates"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">CLASSROOM FEED</span><h3>Announcements</h3>
        <p>Latest instructor announcements and class updates.</p>
      </div></div>
      <ClassroomAnnouncements roomId={room.id} isOwner={false}
        announcements={room.announcements??[]} onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="calendar"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">CLASS SCHEDULE</span><h3>Calendar</h3>
        <p>See shared class events and published assignment deadlines.</p>
      </div></div>
      <ClassroomCalendar room={room} onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="resources"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">LEARNING MATERIALS</span><h3>Resources & files</h3>
        <p>Access files shared privately by your instructor.</p>
      </div></div>
      <ClassroomFiles roomId={room.id} files={room.files??[]} isOwner={false}
        onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="progress"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">YOUR RECORD</span><h3>Grades & progress</h3>
        <p>Only your own classroom submissions and feedback are shown here.</p>
      </div></div>
      <div className="student-classroom-progress-list">
        {room.submissions.length?room.submissions.map(item=><div key={item.id}>
          <div><strong>{room.assignments.find(a=>a.id===item.assignmentId)?.title??"Class activity"}</strong>
            <span>Submitted {fmtDate(item.submittedAt)}</span></div>
          <strong>{item.correct}/{item.total}</strong>
          <button type="button" className="btn secondary small" onClick={()=>{
            setTab("assignments");onReview(item);
          }}>Review <ArrowRight size={14}/></button>
        </div>):<p className="student-classroom-tab-empty">Complete an assignment to see your submitted results.</p>}
      </div>
      <ClassroomRubrics room={room} onRefresh={onRefresh} onToast={onToast}/>
      <ClassroomAttendance room={room} onRefresh={onRefresh} onToast={onToast}/>
      <section className="card student-classroom-leaderboard">
        <h3><Trophy size={17}/> Optional nickname-only leaderboard</h3>
        <p>You decide whether your future submissions appear under a nickname. Your real name is not published in the leaderboard.</p>
        <label className="academy-check">
          <input type="checkbox" checked={leaderboardOptIn}
            onChange={event=>setLeaderboardOptIn(event.target.checked)}/>
          Include my future submissions in the optional leaderboard
        </label>
        {leaderboardOptIn&&<label className="field">
          <span>Leaderboard nickname</span>
          <input maxLength={25} value={alias}
            onChange={event=>setAlias(event.target.value)} aria-label="Leaderboard nickname"/>
        </label>}
        {room.leaderboard.length>0&&<div className="student-classroom-progress-list">
          {room.leaderboard.map((item,index)=><div key={index}>
            <strong>#{index+1}</strong><span>{item.alias}</span>
            <span>{item.points} correct · {item.completed} activities</span>
          </div>)}
        </div>}
      </section>
    </div>}
  </div>;
}
