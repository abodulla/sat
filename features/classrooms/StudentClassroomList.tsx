"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight, BookOpen, Building2, CheckCircle2, ClipboardList,
  Clock3, GraduationCap, Plus, RefreshCw, Search, ShieldCheck, X,
} from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";
import styles from "./StudentClassrooms.module.css";

type Props = Pick<ClassroomsViewProps,
  "rooms" | "busy" | "listLoading" | "listError" | "syncList" |
  "openRoom" | "join" | "code" | "setCode">;
type Filter = "all" | "approved" | "pending";
type Sort = "name" | "instructor" | "progress";
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "IN";

export function StudentClassroomList({
  rooms, busy, listLoading, listError, syncList, openRoom, join, code, setCode,
}: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("name");
  const [formOpen, setFormOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (formOpen) firstField.current?.focus();
  }, [formOpen]);

  const memberships = useMemo(() => rooms.filter(room => room.role === "student" &&
    (room.status === "approved" || room.status === "pending")), [rooms]);
  const approved = memberships.filter(room => room.status === "approved");
  const pending = memberships.filter(room => room.status === "pending");
  const assignments = approved.reduce((sum, room) => sum + room.assignments, 0);
  const completed = approved.reduce((sum, room) => sum + Math.min(room.assignments, room.completed), 0);
  const unavailable = listLoading || Boolean(listError);
  const search = query.trim().toLocaleLowerCase("en-US");
  const visible = memberships.filter(room =>
    (filter === "all" || filter === room.status) &&
    [room.name, room.teacherName, room.description, room.center?.name ?? ""]
      .some(value => value.toLocaleLowerCase("en-US").includes(search))
  ).sort((a, b) => {
    // Approval requests never compete with active classes in progress sorting.
    const statusOrder = Number(a.status === "pending") - Number(b.status === "pending");
    if (statusOrder) return statusOrder;
    const result = sort === "instructor" ? a.teacherName.localeCompare(b.teacherName, "en-US")
      : sort === "progress" ? (b.assignments ? b.completed / b.assignments : 0) - (a.assignments ? a.completed / a.assignments : 0)
      : a.name.localeCompare(b.name, "en-US");
    return result || a.name.localeCompare(b.name, "en-US") || a.id.localeCompare(b.id);
  });
  const hasFilters = Boolean(search || filter !== "all" || sort !== "name");
  const normalizedCode = code.trim().replace(/[\s-]/g, "").toUpperCase();
  const validCode = /^[A-F0-9]{10}$/.test(normalizedCode);

  function closeForm() {
    if (busy) return;
    setFormOpen(false);
    trigger.current?.focus();
  }
  function clearFilters() {
    setQuery(""); setFilter("all"); setSort("name");
  }

  return <div className={`student-analytics ${styles.root}`}>
    <header className={`analytics-header ${styles.header}`} data-student-classrooms-header>
      <div><h2>My Classrooms</h2><p>Find your classes, follow assigned work, and connect with your instructors.</p></div>
      <div className={styles.actions}>
        <button type="button" className="btn secondary" aria-label="Refresh classrooms" disabled={busy || listLoading}
          onClick={() => void syncList()}><RefreshCw size={16} aria-hidden="true" /> Refresh</button>
        <button ref={trigger} type="button" className="btn primary" disabled={busy} aria-expanded={formOpen}
          aria-controls="classroom-entry" onClick={() => formOpen ? closeForm() : setFormOpen(true)}>
          <Plus size={17} aria-hidden="true" /> Join classroom
        </button>
      </div>
    </header>

    <section className="analytics-metrics" aria-label="Classroom summary">
      {[
        { label: "Enrolled classes", value: approved.length, detail: "Approved memberships", Icon: GraduationCap, tone: "violet" },
        { label: "Published activities", value: assignments, detail: "Across enrolled classes", Icon: ClipboardList, tone: "teal" },
        { label: "Submitted activities", value: completed, detail: "Your completed submissions", Icon: CheckCircle2, tone: "teal" },
        { label: "Pending requests", value: pending.length, detail: "Awaiting instructor approval", Icon: Clock3, tone: "amber" },
      ].map(({ label, value, detail, Icon, tone }) => <article key={label} className="card analytics-metric" data-tone={tone}>
        <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
        <div><span>{label}</span><strong>{unavailable ? "—" : value}</strong><small>{detail}</small></div>
      </article>)}
    </section>

    <section className={`card analytics-card ${styles.joinPanel}`} id="classroom-entry" hidden={!formOpen} aria-labelledby="student-join-heading">
      <div className={styles.heading}>
        <div><h3 id="student-join-heading">Request enrollment</h3><p className={styles.muted}>Use the private classroom code provided by your instructor.</p></div>
        <button type="button" className="btn ghost small" disabled={busy} aria-label="Close form" onClick={closeForm}><X size={17} aria-hidden="true" /></button>
      </div>
      <div className={styles.joinLayout}>
        <form className={styles.joinForm} onSubmit={async event => {
          if (busy) { event.preventDefault(); return; }
          if (await join(event)) { setFilter("all"); setQuery(""); setFormOpen(false); trigger.current?.focus(); }
        }}>
          <label className="field"><span>Classroom join code</span>
            <input ref={firstField} required maxLength={128} autoComplete="off" spellCheck={false}
              disabled={busy} placeholder="A1B2C3D4E5" aria-describedby="student-code-help" value={code}
              onChange={event => setCode(event.target.value.toUpperCase())} />
          </label>
          <p id="student-code-help" className={styles.muted}>{normalizedCode && !validCode
            ? "Use a 10-character classroom code (A–F and 0–9), not an instructor invitation code."
            : "Enter the 10-character code shared by your instructor."}</p>
          <button type="submit" className="btn primary" disabled={busy || !validCode}>{busy ? "Sending…" : "Request to join"} <ArrowRight size={16} aria-hidden="true" /></button>
        </form>
        <div className={styles.joinInfo}>
          <strong><ShieldCheck size={17} aria-hidden="true" /> How enrollment works</strong>
          <ol>
            <li><strong>Enter your code.</strong> If a center manages the class, review its access disclosure.</li>
            <li><strong>Wait for approval.</strong> Your instructor reviews your request.</li>
            <li><strong>Open your class.</strong> Access coursework when your membership is approved.</li>
          </ol>
        </div>
      </div>
    </section>

    <section className="card analytics-card hybrid-classroom-directory" aria-labelledby="class-directory-title" aria-busy={listLoading}>
      <div className={styles.heading}><div><h3 id="class-directory-title">Your classes</h3><p className={styles.muted}>{listLoading ? "Refreshing your memberships…" : listError ? "Classroom information is temporarily unavailable." : memberships.length + " classroom " + (memberships.length === 1 ? "membership" : "memberships")}</p></div></div>
      {listError && <div className={styles.notice} role="alert"><p>{listError}</p><button type="button" className="btn secondary small" disabled={listLoading || busy} onClick={() => void syncList()}>Retry loading</button></div>}
      {memberships.length > 0 && !listError && <div className={styles.toolbar}>
        <div className="analytics-segment" role="group" aria-label="Filter classrooms">
          {([{ id: "all", label: "All classes", count: memberships.length }, { id: "approved", label: "Enrolled", count: approved.length }, { id: "pending", label: "Pending", count: pending.length }] as const).map(item =>
            <button type="button" key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label} · {item.count}</button>)}
        </div>
        <label className={styles.search}><Search size={16} aria-hidden="true" /><input type="search" aria-label="Search classrooms" placeholder="Search classes or instructors" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className={styles.sort}>Sort by<select value={sort} onChange={event => setSort(event.target.value as Sort)}>
          <option value="name">Class name</option><option value="instructor">Instructor</option><option value="progress">Submission progress</option>
        </select></label>
      </div>}
      {listLoading ? <p role="status" className={styles.muted}>Loading your classrooms…</p> : listError ? null : visible.length > 0 ? <div className={styles.grid}>
        {visible.map(room => {
          const waiting = room.status === "pending";
          const submitted = Math.min(room.assignments, room.completed);
          const percent = room.assignments ? Math.round(submitted * 100 / room.assignments) : 0;
          return <article key={room.id} className={`hybrid-classroom-card ${styles.roomCard}`} data-pending={waiting}>
            <div className={styles.cardHead}>
              <span className={styles.roomIcon}><BookOpen size={22} aria-hidden="true" /></span>
              <span className={styles.status} data-pending={waiting}>{waiting ? <Clock3 size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}{waiting ? "Awaiting approval" : "Enrolled"}</span>
            </div>
            <h4>{room.name}</h4>
            {room.description && (room.description.length > 140 ? <details><summary>About this class</summary><p className={styles.description}>{room.description}</p></details> : <p className={styles.description}>{room.description}</p>)}
            <div className={styles.teacher}>
              <span className={styles.avatar} aria-hidden="true">{initials(room.teacherName)}</span>
              <div><small>Instructor</small><strong>{room.teacherName}</strong></div>
            </div>
            {room.center && <div className={styles.center}><Building2 size={14} aria-hidden="true" /><span>Managed by {room.center.name}</span></div>}
            {waiting ? <div className={styles.notice}><Clock3 size={15} aria-hidden="true" /><p>Classroom access is locked until your instructor approves this request.</p></div> : <>
              <div className={styles.roomProgress}>
                <div className={styles.progressLabel}><strong>Submission progress</strong><span>{room.assignments ? percent + "%" : "No activities yet"}</span></div>
                <div className={styles.progress} role="progressbar" aria-label={"Submission progress for " + room.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                  <span key={submitted + ":" + room.assignments} style={{ width: percent + "%" }} />
                </div>
                <p className={styles.muted}>{submitted}/{room.assignments} published activities submitted</p>
              </div>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void openRoom(room.id)}>Open classroom <ArrowRight size={16} aria-hidden="true" /></button>
            </>}
          </article>;
        })}
      </div> : <div className={styles.empty}>
        {hasFilters ? <Search size={29} aria-hidden="true" /> : <GraduationCap size={33} aria-hidden="true" />}
        <h4>{hasFilters ? "No matching classrooms" : "Join your first classroom"}</h4>
        <p className={styles.muted}>{hasFilters ? "Try a different search or enrollment filter." : "Ask your instructor for a private classroom code to get started."}</p>
        <button type="button" className="btn secondary" disabled={busy} onClick={() => hasFilters ? clearFilters() : (setFormOpen(true), firstField.current?.focus())}>{hasFilters ? "Clear filters" : "Join classroom"} <ArrowRight size={15} aria-hidden="true" /></button>
      </div>}
      {!listLoading && !listError && memberships.length > 0 && hasFilters && visible.length > 0 && <button type="button" className="btn ghost small" onClick={clearFilters}>Clear filters</button>}
    </section>
  </div>;
}
