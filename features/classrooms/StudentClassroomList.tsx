"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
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
  const search = query.trim().toLocaleLowerCase();
  const visible = memberships.filter(room =>
    (filter === "all" || filter === room.status) &&
    [room.name, room.teacherName, room.description, room.center?.name ?? ""]
      .some(value => value.toLocaleLowerCase().includes(search))
  ).sort((a, b) => {
    // Approval requests never compete with active classes in progress sorting.
    const statusOrder = Number(a.status === "pending") - Number(b.status === "pending");
    if (statusOrder) return statusOrder;
    const result = sort === "instructor" ? a.teacherName.localeCompare(b.teacherName)
      : sort === "progress" ? (b.assignments ? b.completed / b.assignments : 0) - (a.assignments ? a.completed / a.assignments : 0)
      : a.name.localeCompare(b.name);
    return result || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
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
      <div><h2>{ui("My Classrooms")}</h2><p>{ui("Find your classes, follow assigned work, and connect with your instructors.")}</p></div>
      <div className={styles.actions}>
        <button type="button" className="btn secondary" aria-label={ui("Refresh classrooms")} disabled={busy || listLoading}
          onClick={() => void syncList()}><RefreshCw size={16} aria-hidden="true" /> {ui("Refresh")}</button>
        <button ref={trigger} type="button" className="btn primary" disabled={busy} aria-expanded={formOpen}
          aria-controls="classroom-entry" onClick={() => formOpen ? closeForm() : setFormOpen(true)}>
          <Plus size={17} aria-hidden="true" /> {ui("Join classroom")}
        </button>
      </div>
    </header>

    <section className="analytics-metrics" aria-label={ui("Classroom summary")}>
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
        <div><h3 id="student-join-heading">{ui("Request enrollment")}</h3><p className={styles.muted}>{ui("Use the private classroom code provided by your instructor.")}</p></div>
        <button type="button" className="btn ghost small" disabled={busy} aria-label={ui("Close form")} onClick={closeForm}><X size={17} aria-hidden="true" /></button>
      </div>
      <div className={styles.joinLayout}>
        <form className={styles.joinForm} onSubmit={async event => {
          if (busy) { event.preventDefault(); return; }
          if (await join(event)) { setFilter("all"); setQuery(""); setFormOpen(false); trigger.current?.focus(); }
        }}>
          <label className="field"><span>{ui("Classroom join code")}</span>
            <input ref={firstField} required maxLength={128} autoComplete="off" spellCheck={false}
              disabled={busy} placeholder="A1B2C3D4E5" aria-describedby="student-code-help" value={code}
              onChange={event => setCode(event.target.value.toUpperCase())} />
          </label>
          <p id="student-code-help" className={styles.muted}>{normalizedCode && !validCode
            ? ui("Use a 10-character classroom code (A–F and 0–9), not an instructor invitation code.")
            : ui("Enter the 10-character code shared by your instructor.")}</p>
          <button type="submit" className="btn primary" disabled={busy || !validCode}>{busy ? ui("Sending…") : ui("Request to join")} <ArrowRight size={16} aria-hidden="true" /></button>
        </form>
        <div className={styles.joinInfo}>
          <strong><ShieldCheck size={17} aria-hidden="true" /> {ui("How enrollment works")}</strong>
          <ol>
            <li><strong>{ui("Enter your code.")}</strong> {ui("If a center manages the class, review its access disclosure.")}</li>
            <li><strong>{ui("Wait for approval.")}</strong> {ui("Your instructor reviews your request.")}</li>
            <li><strong>{ui("Open your class.")}</strong> {ui("Access coursework when your membership is approved.")}</li>
          </ol>
        </div>
      </div>
    </section>

    <section className="card analytics-card hybrid-classroom-directory" aria-labelledby="class-directory-title" aria-busy={listLoading}>
      <div className={styles.heading}><div><h3 id="class-directory-title">{ui("Your classes")}</h3><p className={styles.muted}>{listLoading ? ui("Refreshing your memberships…") : listError ? ui("Classroom information is temporarily unavailable.") : memberships.length + " classroom " + (memberships.length === 1 ? "membership" : "memberships")}</p></div></div>
      {listError && <div className={styles.notice} role="alert"><p>{listError}</p><button type="button" className="btn secondary small" disabled={listLoading || busy} onClick={() => void syncList()}>{ui("Retry loading")}</button></div>}
      {memberships.length > 0 && !listError && <div className={styles.toolbar}>
        <div className="analytics-segment" role="group" aria-label={ui("Filter classrooms")}>
          {([{ id: "all", label: "All classes", count: memberships.length }, { id: "approved", label: "Enrolled", count: approved.length }, { id: "pending", label: "Pending", count: pending.length }] as const).map(item =>
            <button type="button" key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{ui(item.label)} · {item.count}</button>)}
        </div>
        <label className={styles.search}><Search size={16} aria-hidden="true" /><input type="search" aria-label={ui("Search classrooms")} placeholder={ui("Search classes or instructors")} value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className={styles.sort}>{ui("Sort by")}<select value={sort} onChange={event => setSort(event.target.value as Sort)}>
          <option value="name">{ui("Class name")}</option><option value="instructor">{ui("Instructor")}</option><option value="progress">{ui("Submission progress")}</option>
        </select></label>
      </div>}
      {listLoading ? <p role="status" className={styles.muted}>{ui("Loading your classrooms…")}</p> : listError ? null : visible.length > 0 ? <div className={styles.grid}>
        {visible.map(room => {
          const waiting = room.status === "pending";
          const submitted = Math.min(room.assignments, room.completed);
          const percent = room.assignments ? Math.round(submitted * 100 / room.assignments) : 0;
          return <article key={room.id} className={`hybrid-classroom-card ${styles.roomCard}`} data-pending={waiting}>
            <div className={styles.cardHead}>
              <span className={styles.roomIcon}><BookOpen size={22} aria-hidden="true" /></span>
              <span className={styles.status} data-pending={waiting}>{waiting ? <Clock3 size={13} aria-hidden="true" /> : <CheckCircle2 size={13} aria-hidden="true" />}{waiting ? ui("Awaiting approval") : ui("Enrolled")}</span>
            </div>
            <h4>{room.name}</h4>
            {room.description && (room.description.length > 140 ? <details><summary>{ui("About this class")}</summary><p className={styles.description}>{room.description}</p></details> : <p className={styles.description}>{room.description}</p>)}
            <div className={styles.teacher}>
              <span className={styles.avatar} aria-hidden="true">{initials(room.teacherName)}</span>
              <div><small>{ui("Instructor")}</small><strong>{room.teacherName}</strong></div>
            </div>
            {room.center && <div className={styles.center}><Building2 size={14} aria-hidden="true" /><span>{ui("Managed by")} {room.center.name}</span></div>}
            {waiting ? <div className={styles.notice}><Clock3 size={15} aria-hidden="true" /><p>{ui("Classroom access is locked until your instructor approves this request.")}</p></div> : <>
              <div className={styles.roomProgress}>
                <div className={styles.progressLabel}><strong>{ui("Submission progress")}</strong><span>{room.assignments ? percent + "%" : ui("No activities yet")}</span></div>
                <div className={styles.progress} role="progressbar" aria-label={"Submission progress for " + room.name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
                  <span key={submitted + ":" + room.assignments} style={{ width: percent + "%" }} />
                </div>
                <p className={styles.muted}>{submitted}/{room.assignments} {ui("published activities submitted")}</p>
              </div>
              <button type="button" className="btn primary" disabled={busy} onClick={() => void openRoom(room.id)}>{ui("Open classroom")} <ArrowRight size={16} aria-hidden="true" /></button>
            </>}
          </article>;
        })}
      </div> : <div className={styles.empty}>
        {hasFilters ? <Search size={29} aria-hidden="true" /> : <GraduationCap size={33} aria-hidden="true" />}
        <h4>{hasFilters ? ui("No matching classrooms") : ui("Join your first classroom")}</h4>
        <p className={styles.muted}>{hasFilters ? ui("Try a different search or enrollment filter.") : ui("Ask your instructor for a private classroom code to get started.")}</p>
        <button type="button" className="btn secondary" disabled={busy} onClick={() => hasFilters ? clearFilters() : (setFormOpen(true), firstField.current?.focus())}>{hasFilters ? ui("Clear filters") : ui("Join classroom")} <ArrowRight size={15} aria-hidden="true" /></button>
      </div>}
      {!listLoading && !listError && memberships.length > 0 && hasFilters && visible.length > 0 && <button type="button" className="btn ghost small" onClick={clearFilters}>{ui("Clear filters")}</button>}
    </section>
  </div>;
}
