"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight, BookOpen, CheckCircle2, Clock3, GraduationCap,
  LockKeyhole, Plus, RefreshCw, Search, ShieldCheck, Users,
} from "lucide-react";
import { Head } from "@/features/academy/shared";
import type { ClassroomsViewProps } from "./useClassroomsController";

type DirectoryProps = Pick<
  ClassroomsViewProps,
  | "accountRole" | "syncList" | "busy" | "listLoading" | "listError"
  | "create" | "newName" | "setNewName" | "newDescription"
  | "setNewDescription" | "join" | "code" | "setCode" | "rooms" | "openRoom"
>;
type Filter = "all" | "approved" | "pending";

export function ClassroomList({
  accountRole, syncList, busy, listLoading, listError, create, newName,
  setNewName, newDescription, setNewDescription, join, code, setCode,
  rooms, openRoom,
}: DirectoryProps) {
  const isInstructor = accountRole === "instructor";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const approved = rooms.filter(item => item.status !== "pending");
  const pending = rooms.filter(item => item.status === "pending");
  const visible = useMemo(() => rooms.filter(item => {
    if (filter === "pending" && item.status !== "pending") return false;
    if (filter === "approved" && item.status === "pending") return false;
    return [item.name, item.teacherName, item.description].join(" ")
      .toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  }), [rooms, filter, search]);
  const activityCount = approved.reduce((total, item) => total + item.assignments, 0);
  const students = approved.reduce((total, item) => total + item.students, 0);

  return <>
    <Head
      title={isInstructor ? "My Classrooms" : "My SAT Classrooms"}
      description={isInstructor
        ? "Manage your own SAT groups, enrollment requests and teaching materials."
        : "Everything your instructor shares, from SAT assignments to class updates."}
    >
      <button className="btn ghost" type="button" onClick={() => void syncList()}
        disabled={busy || listLoading}>
        <RefreshCw size={16} className={listLoading ? "classroom-spin" : undefined}/>
        {listLoading ? "Refreshing…" : "Refresh"}
      </button>
    </Head>
    <div className={`hybrid-classroom-landing ${isInstructor ? "is-instructor" : "is-student"}`}>
      <section className="hybrid-classroom-hero">
        <div className="hybrid-classroom-hero__copy">
          <span className="hybrid-classroom-eyebrow">
            {isInstructor ? "TEACHING WORKSPACE / DIGITAL SAT" : "YOUR SAT LEARNING / CLASSROOMS"}
          </span>
          <h2>{isInstructor ? "Everything you need to lead your classes." :
            "Your classes, your next step."}</h2>
          <p>{isInstructor
            ? "Bring enrollments, activities and feedback into one private workspace. Choose a classroom below to manage its teaching workflow."
            : "Join with your instructor’s private code, follow your assignments and revisit feedback—all in one place."}</p>
        </div>
        <div className="hybrid-classroom-hero__stats" aria-label="Classroom summary">
          <div><strong>{rooms.length}</strong><span>{isInstructor ? "Owned classrooms" : "My classrooms"}</span></div>
          <div><strong>{isInstructor ? students : approved.length}</strong>
            <span>{isInstructor ? "Student enrollments" : "Approved classes"}</span></div>
          <div><strong>{isInstructor ? activityCount : pending.length}</strong>
            <span>{isInstructor ? "Published activities" : "Awaiting approval"}</span></div>
        </div>
      </section>

      <div className="hybrid-classroom-entry">
        <section className="card hybrid-classroom-entry__form">
          <div className="hybrid-classroom-heading">
            <span className="hybrid-classroom-heading__icon">
              {isInstructor ? <GraduationCap size={21}/> : <LockKeyhole size={21}/>}
            </span>
            <div>
              <h3>{isInstructor ? "Create a SAT classroom" : "Join a classroom"}</h3>
              <p>{isInstructor
                ? "Set up a private learning space for your students."
                : "Request access using the code given to you by your instructor."}</p>
            </div>
          </div>
          {isInstructor ? <form onSubmit={create} className="hybrid-classroom-form">
            <label className="field">
              <span>Classroom name</span>
              <input required minLength={3} maxLength={85} value={newName}
                onChange={event=>setNewName(event.target.value)}
                placeholder="SAT Reading & Writing · Group A"/>
            </label>
            <label className="field">
              <span>Class description</span>
              <textarea rows={2} maxLength={500} value={newDescription}
                onChange={event=>setNewDescription(event.target.value)}
                placeholder="Goals, subjects and session plan"/>
            </label>
            <button type="submit" disabled={busy} className="btn primary">
              <Plus size={16}/> {busy ? "Creating…" : "Create classroom"}
            </button>
          </form> : <form onSubmit={join} className="hybrid-classroom-form">
            <label className="field">
              <span>10-character classroom join code</span>
              <input required maxLength={128} spellCheck={false} autoComplete="off"
                value={code} onChange={event=>setCode(event.target.value.toUpperCase())}
                placeholder="A1B2C3D4E5" aria-describedby="classroom-code-help"/>
            </label>
            <p id="classroom-code-help" className="hybrid-classroom-field-help">
              Ask your teacher for a student classroom code, not an instructor invitation code.
            </p>
            <button className="btn primary" type="submit" disabled={busy}>
              <ArrowRight size={16}/> {busy ? "Sending request…" : "Request to join"}
            </button>
          </form>}
        </section>
        <aside className="card hybrid-classroom-entry__guide">
          <span className="hybrid-classroom-eyebrow">HOW IT WORKS</span>
          <h3>{isInstructor ? "From setup to progress" : "From request to learning"}</h3>
          <div className="hybrid-classroom-guide-list">
            {(isInstructor ? [
              {icon:<Plus size={17}/>,title:"Create & invite",text:"Name a classroom, then share its private join code."},
              {icon:<Users size={17}/>,title:"Approve enrollment",text:"Decide who may enter before showing materials."},
              {icon:<BookOpen size={17}/>,title:"Assign & review",text:"Publish SAT work and respond to submissions."},
            ] : [
              {icon:<LockKeyhole size={17}/>,title:"Request access",text:"Use the 10-character code from your teacher."},
              {icon:<ShieldCheck size={17}/>,title:"Wait for approval",text:"A request does not grant access until it is approved."},
              {icon:<CheckCircle2 size={17}/>,title:"Study & review",text:"Complete coursework and read your private feedback."},
            ]).map(item=><div className="hybrid-classroom-guide-step" key={item.title}>
              <span aria-hidden="true">{item.icon}</span>
              <div><strong>{item.title}</strong><p>{item.text}</p></div>
            </div>)}
          </div>
          <p className="hybrid-classroom-privacy">
            <ShieldCheck size={15} aria-hidden="true"/>
            {isInstructor
              ? "Only the classroom owner can manage members, assignments and private grades."
              : "Only approved members can open materials. Your grades remain private."}
          </p>
        </aside>
      </div>

      <section className="card hybrid-classroom-directory" aria-busy={listLoading}>
        <div className="hybrid-classroom-directory__top">
          <div>
            <span className="hybrid-classroom-eyebrow">CLASSROOM DIRECTORY</span>
            <h3>{isInstructor ? "Your teaching groups" : "My classrooms & requests"}</h3>
            <p>{rooms.length
              ? `${approved.length} active ${isInstructor ? "classrooms" : "enrollments"}${!isInstructor && pending.length ? ` · ${pending.length} pending` : ""}`
              : isInstructor ? "Your new classes appear here." : "Your approved and pending classes appear here."}</p>
          </div>
          <div className="hybrid-classroom-directory__tools">
            <label className="hybrid-classroom-search">
              <Search size={17} aria-hidden="true"/>
              <span className="sr-only">Search classrooms</span>
              <input type="search" placeholder="Search classrooms"
                value={search} onChange={event=>setSearch(event.target.value)}/>
            </label>
            {!isInstructor && <div className="hybrid-classroom-filters"
              role="group" aria-label="Filter classroom status">
              {([["all","All"],["approved","Approved"],["pending","Pending"]] as const).map(([value,label])=>
                <button key={value} type="button" aria-pressed={filter===value}
                  className={filter===value?"is-active":""} onClick={()=>setFilter(value)}>{label}</button>)}
            </div>}
          </div>
        </div>
        {listError && <div className="classroom-error" role="alert">
          <p>{listError}</p>
          <button className="btn secondary small" type="button"
            disabled={listLoading} onClick={()=>void syncList()}>Retry loading</button>
        </div>}
        {listLoading && !rooms.length ? <p className="hybrid-classroom-empty" role="status">
          Loading your classrooms…
        </p> : visible.length > 0 ?
          <div className="hybrid-classroom-cards">
            {visible.map(classroom=>{
              const waiting=classroom.status==="pending";
              return <article className={`hybrid-classroom-card ${waiting?"is-pending":""}`} key={classroom.id}>
                <div className="hybrid-classroom-card__top">
                  <span className="hybrid-classroom-card__symbol" aria-hidden="true">
                    {waiting?<Clock3 size={20}/>:<GraduationCap size={20}/>}</span>
                  <span className={`hybrid-classroom-card__status ${waiting?"is-pending":""}`}>
                    {waiting?"Awaiting approval":isInstructor?"Owner":"Enrolled"}</span>
                </div>
                <h4>{classroom.name}</h4>
                {classroom.center && <p>Managed by {classroom.center.name}</p>}
                <p>{classroom.description || (waiting
                  ? "Your enrollment request is awaiting review."
                  : "Your SAT classroom learning space.")}</p>
                <div className="hybrid-classroom-card__meta">
                  <span><Users size={14}/> {isInstructor?`${classroom.students} students`:classroom.teacherName}</span>
                  {!waiting && <span><BookOpen size={14}/> {classroom.assignments} activities</span>}
                </div>
                {waiting ? <div className="hybrid-classroom-card__pending">
                  <Clock3 size={15}/> Classroom approval is required.
                </div> : <button className="btn secondary" type="button"
                  disabled={busy} onClick={()=>void openRoom(classroom.id)}>
                  {isInstructor?"Manage classroom":"Open classroom"} <ArrowRight size={16}/>
                </button>}
              </article>;
            })}
          </div> : <div className="hybrid-classroom-empty">
            <GraduationCap size={28} aria-hidden="true"/>
            <h4>{search || filter!=="all" ? "No classrooms match your filters" :
              isInstructor?"Create your first classroom":"No classrooms yet"}</h4>
            <p>{search || filter!=="all"
              ? "Try clearing the search or changing the status filter."
              : isInstructor
                ? "Use the form above to set up a private SAT teaching space."
                : "Ask your instructor for a join code. Your request will appear here."}</p>
            {(search || filter!=="all") && <button type="button" className="btn ghost small"
              onClick={()=>{setSearch("");setFilter("all");}}>Clear filters</button>}
          </div>}
      </section>
    </div>
  </>;
}
