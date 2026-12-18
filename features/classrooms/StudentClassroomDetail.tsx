"use client";
import { useCommittedCallback } from "@/lib/client/useCommittedCallback";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
import styles from "./StudentClassrooms.module.css";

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

function hasExpired(date: string | null, now: number): boolean {
  const deadline = Date.parse(date ?? "");
  return Number.isFinite(deadline) && now > deadline;
}
function dueLabel(value:string|null):string {
  return value ? `Due ${fmtDate(value)}` : "No deadline";
}

export function StudentClassroomDetail({
  room, onBack, onRefresh, onToast, onStart, review, onReview,
  busy, leaderboardOptIn, setLeaderboardOptIn, alias, setAlias,
  focusAssignmentId, focusSection,
}: Props) {
  const { t: ui } = useInterfaceLanguage();
  const [tab, setTab] = useState<Tab>("assignments");
  const [status, setStatus] = useState<Status>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"deadline" | "newest">("deadline");
  const [refreshing, setRefreshing] = useState(false);
  const submissions = useMemo(() =>
    new Map(room.submissions.map(item => [item.assignmentId, item])), [room.submissions]);
  const now = Date.now();
  const completed = room.assignments.filter(item => submissions.has(item.id)).length;
  const open = room.assignments.filter(item =>
    !submissions.has(item.id) && !hasExpired(item.dueAt, now));
  const closed = room.assignments.length - completed - open.length;
  const percent = room.assignments.length ? Math.round(100 * completed / room.assignments.length) : 0;
  const next = [...open].sort((a,b) => {
    const deadline = (value:string|null) => {
      const time = Date.parse(value ?? "");
      return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
    };
    return deadline(a.dueAt) - deadline(b.dueAt) || a.createdAt.localeCompare(b.createdAt);
  })[0];
  const filtered = room.assignments.filter(item=>{
    const submitted = submissions.has(item.id);
    const expired = hasExpired(item.dueAt, now);
    if(status==="open" && (submitted || expired))return false;
    if(status==="submitted" && !submitted)return false;
    if(status==="closed" && (submitted || !expired))return false;
    return [item.title,item.description,item.kind,item.section].join(" ")
      .toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  }).sort((a,b) => {
    if (sort === "newest") return b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
    const rank = (item:ActivitySummary) => submissions.has(item.id) ? 2 : hasExpired(item.dueAt, now) ? 1 : 0;
    const deadline = (item:ActivitySummary) => {
      const time = Date.parse(item.dueAt ?? "");
      return Number.isFinite(time) ? time : Number.POSITIVE_INFINITY;
    };
    return rank(a) - rank(b) || deadline(a) - deadline(b) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id);
  });

  const reviewAssignment = useCommittedCallback((id: string) => {
    const submission = room.submissions.find(item=>item.assignmentId===id);
    if (submission) onReview(submission);
  });
  useEffect(()=>{
    if (focusAssignmentId) {
      setTab("assignments");
      setStatus("all");
      setQuery("");
      reviewAssignment(focusAssignmentId);
      const frame=requestAnimationFrame(()=>
        document.getElementById("student-classroom-activity-"+focusAssignmentId)
          ?.scrollIntoView({block:"center",behavior:"smooth"}));
      return()=>cancelAnimationFrame(frame);
    }
    if(focusSection==="activities")setTab("assignments");
    else if(focusSection==="calendar")setTab("calendar");
    else if(focusSection==="resources")setTab("resources");
    else if(focusSection==="feedback"||focusSection==="analytics")setTab("progress");
  },[room.id,focusAssignmentId,focusSection,reviewAssignment]);

  useEffect(() => {
    if (review?.id && tab === "assignments") {
      document.getElementById("student-classroom-review")?.scrollIntoView({block: "start"});
    }
  }, [review?.id, tab]);

  function selectTab(target:Tab){
    setTab(target);
    if(target!=="assignments")onReview(null);
  }
  async function refresh(){
    if (refreshing || busy) return;
    setRefreshing(true);
    try{await onRefresh();onToast("Classroom is up to date.");}
    catch(error){onToast(error instanceof Error?error.message:"Could not refresh classroom.",true);}
    finally{setRefreshing(false);}
  }

  return <div className={`student-classroom-detail student-analytics ${styles.detail}`}>
    <div className="student-classroom-backline">
      <button type="button" className="btn ghost" onClick={onBack}>
        <ChevronLeft size={16}/> {ui("All classrooms")}
      </button>
      <button type="button" className="btn secondary" disabled={busy || refreshing}
        onClick={()=>void refresh()}><RefreshCw size={16} aria-hidden="true"/> {refreshing ? ui("Refreshing…") : ui("Refresh")}</button>
    </div>
    <header className={styles.detailHero} data-student-classroom-header><div>
      <span className={styles.detailEyebrow}><GraduationCap size={16} aria-hidden="true"/> {ui("Student classroom")}</span>
      <h2>{room.name}</h2>
      {room.description && <p>{room.description}</p>}
      {room.center && <p>{ui("Managed by")} {room.center.name}</p>}
      <div className="student-classroom-hero__teacher">
        <span className="student-classroom-hero__avatar" aria-hidden="true">
          {room.teacherName.slice(0,2).toUpperCase()}
        </span>
        <div><span>{ui("Instructor")}</span><strong>{room.teacherName}</strong></div>
        <span className="student-classroom-hero__verified"><ShieldCheck size={15}/> {ui("Approved member")}</span>
      </div>
    </div></header>

    <div className={styles.detailOverview}>
      <section className={styles.detailCard} aria-label={ui("Classroom submission progress")}>
        <h3>{ui("Your classroom progress")}</h3>
        <div className={styles.ringLayout}>
          <svg viewBox="0 0 144 144" role="img" aria-label={completed + " of " + room.assignments.length + " published activities submitted"}>
            <circle cx="72" cy="72" r="57" fill="none" stroke="var(--v2-border)" strokeWidth="12" />
            {percent > 0 && <circle key={completed + ":" + room.assignments.length} cx="72" cy="72" r="57"
              fill="none" stroke="var(--v2-accent)" strokeWidth="12" strokeLinecap="round" pathLength="100"
              strokeDasharray={percent + " 100"} className="sat-chart-arc" transform="rotate(-90 72 72)" />}
            <text x="72" y="70" fontSize="25" fontWeight="800" textAnchor="middle" fill="var(--v2-foreground)">{room.assignments.length ? percent + "%" : "—"}</text>
            <text x="72" y="88" fontSize="10" textAnchor="middle" fill="var(--v2-muted)">{ui("Submitted")}</text>
          </svg>
          <div className={styles.ringMetrics}>
            <div><span>{ui("Submitted")}</span><strong>{completed}</strong></div>
            <div><span>{ui("Available to start")}</span><strong>{open.length}</strong></div>
            <div><span>{ui("Past deadline")}</span><strong>{closed}</strong></div>
          </div>
        </div>
        <p className={styles.muted}>{ui("Based on your own submissions, not an SAT score or class ranking.")}</p>
        <button type="button" className="btn secondary small" onClick={()=>selectTab("progress")}>{ui("View grades & progress")} <ArrowRight size={15} aria-hidden="true" /></button>
      </section>
      <section className={styles.detailCard} aria-label={ui("Next assignment")}>
        <h3>{next?.dueAt ? ui("Next assignment deadline") : ui("Your next activity")}</h3>
        {next ? <>
          <span className={styles.nextTitle}>{next.title}</span>
          <p className={styles.nextMeta}>{dueLabel(next.dueAt)} · {next.count} {ui("questions ·")} {next.durationMinutes} {ui("min")}</p>
          <p className={styles.muted}>{next.description || "SAT practice assigned by your instructor."}</p>
          <div className={styles.nextActions}>
            <button type="button" className="btn primary" disabled={busy || refreshing} onClick={()=>onStart(next)}><Play size={16} aria-hidden="true" /> {ui("Start assignment")}</button>
            <button type="button" className="btn secondary" onClick={()=>{selectTab("assignments");setStatus("open");setQuery("");}}>{ui("View to-do list")}</button>
          </div>
        </> : <>
          <strong className={styles.nextTitle}>{room.assignments.length ? ui("No available assignments") : ui("No assignments published yet")}</strong>
          <p className={styles.muted}>{closed > 0 ? ui("Some unsubmitted assignments have passed their deadlines. Contact your instructor for help.") : ui("Check announcements or your class calendar for updates.")}</p>
          <button type="button" className="btn secondary small" onClick={()=>selectTab("calendar")}>{ui("Class calendar")} <ArrowRight size={14} aria-hidden="true" /></button>
        </>}
      </section>
    </div>

    <nav className={`student-classroom-tabs ${styles.tabBar}`} aria-label={ui("Student classroom sections")}>
      {TABS.map(item=>{
        const Icon=item.icon;
        return <button type="button" key={item.id} onClick={()=>selectTab(item.id)}
          aria-current={tab===item.id?"page":undefined}
          className={tab===item.id?"is-active":""}>
          <Icon size={17} aria-hidden="true"/>{ui(item.label)}
          {item.id==="assignments"&&open.length>0&&<small>{open.length}</small>}
          {item.id==="updates"&&(room.announcements?.length??0)>0&&<small>{room.announcements.length}</small>}
          {item.id==="resources"&&(room.files?.length??0)>0&&<small>{room.files!.length}</small>}
        </button>;
      })}
    </nav>

    {tab==="assignments"&&<section className="student-classroom-panel" aria-labelledby="student-classroom-assignment-heading">
      <div className="student-classroom-panel__head">
        <div><span className="hybrid-classroom-eyebrow">{ui("ASSIGNED WORK")}</span>
          <h3 id="student-classroom-assignment-heading">{ui("Assignments & quizzes")}</h3>
          <p>{ui("Start work, check due dates and review grades from submitted activities.")}</p></div>
        <label className="hybrid-classroom-search">
          <Search size={17} aria-hidden="true"/>
          <span className="sr-only">{ui("Search assigned work")}</span>
          <input type="search" placeholder={ui("Find an activity")} value={query}
            onChange={event=>setQuery(event.target.value)}/>
        </label>
      </div>
      <div className="student-classroom-filters" role="group" aria-label={ui("Filter your assignments")}>
        {([["all","All"],["open","To do"],["submitted","Submitted"],["closed","Past deadline"]] as const)
          .map(([value,label])=><button key={value} type="button" aria-pressed={status===value}
            className={status===value?"is-active":""} onClick={()=>setStatus(value)}>{label}<small aria-hidden="true"> · {value==="all"?room.assignments.length:value==="open"?open.length:value==="submitted"?completed:closed}</small></button>)}
      </div>
      <div className={styles.toolbar}><span className={styles.muted}>{filtered.length} {ui("of")} {room.assignments.length} {ui("activities")}</span><label className={styles.sort}>{ui("Sort by")}<select value={sort} onChange={event=>setSort(event.target.value as "deadline" | "newest")}><option value="deadline">{ui("To do & deadlines first")}</option><option value="newest">{ui("Newest published")}</option></select></label></div>
      {filtered.length ? <div className="student-classroom-assignment-grid">
        {filtered.map(activity=>{
          const submission=submissions.get(activity.id);
          const expired=hasExpired(activity.dueAt, now);
          return <article className="student-classroom-assignment" key={activity.id}
            id={"student-classroom-activity-"+activity.id}>
            <div className="student-classroom-assignment__head">
              <span className="student-classroom-pill">{activity.kind}</span>
              <span className={`student-classroom-pill ${submission?"is-done":expired?"is-closed":"is-open"}`}>
                {submission?<><CheckCircle2 size={14}/> {ui("Submitted")}</>:
                  expired?<><Clock3 size={14}/> {ui("Closed")}</>:<><Clock3 size={14}/> {ui("To do")}</>}
              </span>
            </div>
            <h4>{activity.title}</h4>
            <p>{activity.description || "SAT practice assigned by your instructor."}</p>
            <div className="student-classroom-assignment__meta">
              <span><BookOpen size={14}/> {activity.count} {ui("questions")}</span>
              <span><Clock3 size={14}/> {activity.durationMinutes} {ui("min")}</span>
              <span><CalendarDays size={14}/> {dueLabel(activity.dueAt)}</span>
            </div>
            {submission ? <div className="student-classroom-assignment__footer">
              <span className="student-classroom-score">
                {submission.correct}/{submission.total} {ui("correct")}
              </span>
              <button className="btn secondary" type="button" onClick={()=>onReview(submission)}>
                {ui("Review answers")}{(submission.teacherFeedback||submission.teacherRubric)?" " + ui("& feedback"):""}
                <ArrowRight size={15}/>
              </button>
            </div> : expired ? <p className="student-classroom-closed-note">
              {ui("The submission deadline has passed. Contact your instructor for help.")}
            </p> : <button type="button" className="btn primary" disabled={busy}
              onClick={()=>onStart(activity)}><Play size={15}/> {ui("Start")} {activity.kind}</button>}
          </article>;
        })}
      </div>:<div className="student-classroom-tab-empty">
        <ClipboardList size={25}/><strong>{ui("No matching assignments")}</strong>
        <p>{query||status!=="all"?ui("Change your search or status filter."):ui("Your instructor has not published any activities yet.")}</p>
        {(query||status!=="all")&&<button type="button" className="btn ghost small"
          onClick={()=>{setQuery("");setStatus("all");}}>{ui("Clear filters")}</button>}
      </div>}
      {review&&<section id="student-classroom-review" className="student-classroom-review"
        aria-labelledby="student-classroom-review-title">
        <div className="student-classroom-review__heading">
          <div><span className="hybrid-classroom-eyebrow">{ui("PRIVATE SUBMISSION REVIEW")}</span>
            <h3 id="student-classroom-review-title">{ui("Your answer review")}</h3></div>
          <button type="button" className="btn ghost" onClick={()=>onReview(null)}>{ui("Close review")}</button>
        </div>
        <strong className="student-classroom-review__score">{review.correct}/{review.total} {ui("correct")}</strong>
        {!review.review.length&&<p role="status">{ui("Your instructor has held the answer review. Refresh the classroom after release.")}</p>}
        {review.review.map((item,index)=><article key={index} className="student-classroom-review__question">
          <span className={item.isCorrect?"student-classroom-pill is-done":"student-classroom-pill is-open"}>
            {item.isCorrect?ui("Correct"):ui("Review")} · {item.category}
          </span>
          {item.passage && <div className={styles.reviewPassage}>{item.passage}</div>}
          <h4>{item.prompt}</h4>
          <p>{ui("Your answer:")} {item.answerType==="numeric" ? item.numericResponse?.trim() || "Unanswered" : item.selected===-1?ui("Unanswered"):item.options[item.selected]??"Unanswered"}</p>
          <p>{ui("Correct answer:")} {item.answerType==="numeric" ? item.numericAnswer ?? "Not available" : item.options[item.correct]??"Not available"}</p>
          <p className="student-classroom-review__explanation">{item.explanation}</p>
        </article>)}
        {review.teacherFeedback&&<div className="student-classroom-review__feedback">
          <strong>{ui("Instructor feedback")}</strong><p>{review.teacherFeedback}</p>
        </div>}
        {review.teacherRubric?.comment&&<div className="student-classroom-review__feedback">
          <strong>{ui("Instructor rubric comments")}</strong><p>{review.teacherRubric.comment}</p>
        </div>}
      </section>}
    </section>}

    {tab==="updates"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">{ui("CLASSROOM FEED")}</span><h3>{ui("Announcements")}</h3>
        <p>{ui("Latest instructor announcements and class updates.")}</p>
      </div></div>
      <ClassroomAnnouncements roomId={room.id} isOwner={false}
        announcements={room.announcements??[]} onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="calendar"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">{ui("CLASS SCHEDULE")}</span><h3>{ui("Calendar")}</h3>
        <p>{ui("See shared class events and published assignment deadlines.")}</p>
      </div></div>
      <ClassroomCalendar room={room} onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="resources"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">{ui("LEARNING MATERIALS")}</span><h3>{ui("Resources & files")}</h3>
        <p>{ui("Access files shared privately by your instructor.")}</p>
      </div></div>
      <ClassroomFiles roomId={room.id} files={room.files??[]} isOwner={false}
        onRefresh={onRefresh} onToast={onToast}/>
    </div>}

    {tab==="progress"&&<div className="student-classroom-panel">
      <div className="student-classroom-panel__head"><div>
        <span className="hybrid-classroom-eyebrow">{ui("YOUR RECORD")}</span><h3>{ui("Grades & progress")}</h3>
        <p>{ui("Only your own classroom submissions and feedback are shown here.")}</p>
      </div></div>
      <div className="student-classroom-progress-list">
        {room.submissions.length?room.submissions.map(item=><div key={item.id}>
          <div><strong>{room.assignments.find(a=>a.id===item.assignmentId)?.title??"Class activity"}</strong>
            <span>{ui("Submitted")} {fmtDate(item.submittedAt)}</span></div>
          <strong>{item.correct}/{item.total}</strong>
          <button type="button" className="btn secondary small" onClick={()=>{
            setTab("assignments");onReview(item);
          }}>{ui("Review")} <ArrowRight size={14}/></button>
        </div>):<p className="student-classroom-tab-empty">{ui("Complete an assignment to see your submitted results.")}</p>}
      </div>
      <ClassroomRubrics room={room} onRefresh={onRefresh} onToast={onToast}/>
      <ClassroomAttendance room={room} onRefresh={onRefresh} onToast={onToast}/>
      <section className="card student-classroom-leaderboard">
        <h3><Trophy size={17}/> {ui("Optional nickname-only leaderboard")}</h3>
        <p>{ui("You decide whether your future submissions appear under a nickname. Your real name is not published in the leaderboard.")}</p>
        <label className="academy-check">
          <input type="checkbox" checked={leaderboardOptIn}
            onChange={event=>setLeaderboardOptIn(event.target.checked)}/>
          {ui("Include my future submissions in the optional leaderboard")}
        </label>
        {leaderboardOptIn&&<label className="field">
          <span>{ui("Leaderboard nickname")}</span>
          <input maxLength={25} value={alias}
            onChange={event=>setAlias(event.target.value)} aria-label={ui("Leaderboard nickname")}/>
        </label>}
        {room.leaderboard.length>0&&<div className="student-classroom-progress-list">
          {room.leaderboard.map((item,index)=><div key={index}>
            <strong>#{index+1}</strong><span>{item.alias}</span>
            <span>{item.points} {ui("correct ·")} {item.completed} {ui("activities")}</span>
          </div>)}
        </div>}
      </section>
    </div>}
  </div>;
}
