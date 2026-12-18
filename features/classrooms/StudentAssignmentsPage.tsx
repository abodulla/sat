"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRight, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  ClipboardList, Clock3, FileText, GraduationCap, MessageCircle, RefreshCw, Search,
} from "lucide-react";
import { useDashboardResource } from "@/features/dashboard/hooks/useDashboardResource";
import {
  assignmentDueSoon, assignmentStatus, assignmentSummary, filterStudentAssignments,
  type AssignmentFilters, type AssignmentKind, type AssignmentSort,
  type StudentAssignment, type StudentAssignmentDirectory,
} from "@/lib/domain/student-assignments";
import type { ClassroomSection } from "./types";
import styles from "./StudentAssignmentsPage.module.css";

type Props = {
  accountId: string;
  openClassroom: (id: string, assignmentId?: string, section?: ClassroomSection) => void;
  onOpenClassroomList: () => void;
  onOpenCalendar: () => void;
};

const PAGE_SIZE = 12;
const DEFAULT_FILTERS: AssignmentFilters = { roomId: null, status: "all", kind: "all", query: "", sort: "priority" };
const STATUS_LABELS = { all: "All work", open: "To do", "due-soon": "Due this week", submitted: "Submitted", closed: "Past deadline" } as const;
const KINDS = { assignment: "Assignment", quiz: "Quiz", exam: "Exam" } as const;
const sectionLabel = (section: StudentAssignment["section"]) => section === "rw" ? "Reading & Writing" : section === "math" ? "Math" : "Mixed SAT";
const formatDate = (value: string) => {
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "Date unavailable";
};
const dueLabel = (value: string | null) => value ? "Due " + formatDate(value) : "No deadline";

function CompletionRing({ submitted, total }: { submitted: number; total: number }) {
  const { t: ui } = useInterfaceLanguage();
  const percent = total ? Math.round(100 * submitted / total) : 0;
  return <svg viewBox="0 0 144 144" role="img" aria-label={submitted + " of " + total + " published activities submitted"}>
    <circle cx="72" cy="72" r="57" fill="none" stroke="var(--v2-border)" strokeWidth="12" />
    {percent > 0 && <circle key={submitted + ":" + total} cx="72" cy="72" r="57" fill="none"
      stroke="var(--v2-accent)" strokeWidth="12" strokeLinecap="round" pathLength="100"
      strokeDasharray={percent + " 100"} transform="rotate(-90 72 72)" className="sat-chart-arc" />}
    <text x="72" y="70" textAnchor="middle" fontSize="25" fontWeight="800" fill="var(--v2-foreground)">{total ? percent + "%" : "—"}</text>
    <text x="72" y="88" textAnchor="middle" fontSize="10" fill="var(--v2-muted)">{ui("Submitted")}</text>
  </svg>;
}

function AssignmentRow({ item, now, onOpen }: { item: StudentAssignment; now: number; onOpen: () => void }) {
  const { t: ui } = useInterfaceLanguage();
  const status = assignmentStatus(item, now);
  const soon = assignmentDueSoon(item, now);
  const submission = item.submission;
  return <article className={styles.item} data-assignment-id={item.id} data-room-id={item.roomId}>
    <span className={styles.itemIcon} data-status={status}>
      {status === "submitted" ? <CheckCircle2 size={21} aria-hidden="true" /> : <ClipboardList size={21} aria-hidden="true" />}
    </span>
    <div className={styles.itemContent}>
      <div className={styles.rowTop}>
        <h4>{item.title}</h4>
        <div className={styles.meta}>
          <span className={styles.chip} data-tone={soon ? "soon" : status}>{status === "submitted" ? ui("Submitted") : status === "closed" ? ui("Past deadline") : soon ? ui("Due within 7 days") : ui("To do")}</span>
          <span className={styles.chip}>{KINDS[item.kind]}</span>
        </div>
      </div>
      <div className={styles.meta}>
        <span><GraduationCap size={14} aria-hidden="true" /> {item.roomName}</span>
        <span>{item.teacherName}</span>
        <span>{sectionLabel(item.section)}</span>
      </div>
      <div className={styles.meta}>
        <span><CalendarDays size={14} aria-hidden="true" /> {dueLabel(item.dueAt)}</span>
        <span><FileText size={14} aria-hidden="true" /> {item.count} {ui("questions")}</span>
        <span><Clock3 size={14} aria-hidden="true" /> {item.durationMinutes} {ui("min")}</span>
      </div>
      {item.description && <details><summary className={styles.descriptionSummary}>{ui("Assignment instructions")}</summary><p className={styles.description}>{item.description}</p></details>}
      {status === "closed" && <p className={styles.muted}>{ui("The deadline has passed. Ask your instructor about next steps.")}</p>}
      {submission && <div className={styles.meta}>
        <span>{ui("Submitted")} {formatDate(submission.submittedAt)}</span>
        {submission.hasFeedback && <span><MessageCircle size={14} aria-hidden="true" /> {ui("Instructor feedback")}</span>}
        {submission.hasRubric && <span>{ui("Rubric available")}</span>}
      </div>}
    </div>
    <div className={styles.itemActions}>
      {submission && <>
        <strong>{submission.correct}/{submission.total} {ui("correct")}</strong>
        <small>{ui("Objective question score")}</small>
      </>}
      <button type="button" className={"btn " + (status === "open" ? "primary" : "secondary") + " small"} onClick={onOpen}>
        {submission ? submission.hasFeedback || submission.hasRubric ? ui("Review answers & feedback") : ui("Review answers") : status === "closed" ? ui("View assignment") : ui("Open assignment")} <ArrowRight size={15} aria-hidden="true" />
      </button>
    </div>
  </article>;
}

export function StudentAssignmentsPage({ accountId, openClassroom, onOpenClassroomList, onOpenCalendar }: Props) {
  const { t: ui } = useInterfaceLanguage();
  const load = useCallback(async (signal: AbortSignal): Promise<StudentAssignmentDirectory> => {
    const response = await fetch("/api/dashboard/student-assignments", {
      cache: "no-store",
      credentials: "same-origin",
      headers: { "X-SAT-Request": "1", "X-SAT-Account": accountId },
      signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw Error(result?.error || "Unable to load assignments.");
    if (!result || !Array.isArray(result.assignments) || !Array.isArray(result.classrooms)) throw Error("Assignment data is unavailable.");
    return result as StudentAssignmentDirectory;
  }, [accountId]);
  const resource = useDashboardResource(load);
  const [filters, setFilters] = useState<AssignmentFilters>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", tick); };
  }, []);
  const directory = !resource.error && !resource.loading ? resource.data : null;
  const items = useMemo(() => directory?.assignments ?? [], [directory?.assignments]);
  const summary = assignmentSummary(items, now);
  const filtered = useMemo(() => filterStudentAssignments(items, filters, now), [items, filters, now]);
  const next = filterStudentAssignments(items, { ...DEFAULT_FILTERS, status: "open" }, now)[0];
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const activeFilters = filters.roomId !== null || filters.status !== "all" || filters.kind !== "all" || filters.query.trim() !== "" || filters.sort !== "priority";
  const countFor = (status: AssignmentFilters["status"]) => status === "all" ? items.length : status === "due-soon" ? summary.dueSoon : summary[status];

  function updateFilter<K extends keyof AssignmentFilters>(key: K, value: AssignmentFilters[K]) {
    setFilters(previous => ({ ...previous, [key]: value }));
    setPage(1);
  }
  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  }
  function open(item: StudentAssignment) {
    openClassroom(item.roomId, item.id, "activities");
  }

  return <div className={`student-analytics ${styles.root}`} data-student-assignments-page>
    <header className={`analytics-header ${styles.header}`}>
      <div><h2>{ui("My Assignments")}</h2><p>{ui("Manage coursework from all your approved classrooms in one place.")}</p></div>
      <div className={styles.headerActions}>
        <button type="button" className="btn secondary" disabled={resource.loading} onClick={resource.refresh}><RefreshCw size={16} aria-hidden="true" /> {resource.loading ? ui("Refreshing…") : ui("Refresh")}</button>
        <button type="button" className="btn secondary" onClick={onOpenCalendar}><CalendarDays size={16} aria-hidden="true" /> {ui("Calendar")}</button>
        <button type="button" className="btn primary" onClick={onOpenClassroomList}><GraduationCap size={17} aria-hidden="true" /> {ui("My Classrooms")}</button>
      </div>
    </header>

    {resource.loading ? <section className="card analytics-card" role="status"><p className={styles.muted}>{ui("Loading your classroom assignments…")}</p></section> :
      resource.error || !directory ? <section className="card analytics-card"><div className={styles.notice} role="alert"><p>{resource.error || "Assignment data is unavailable."}</p><button type="button" className="btn secondary small" onClick={resource.refresh}>{ui("Try again")}</button></div></section> : <>
      {directory.unavailableCount > 0 && <div className={styles.notice} role="alert"><p>{directory.unavailableCount} {ui("enrolled")} {directory.unavailableCount === 1 ? ui("classroom could") : ui("classrooms could")} {ui("not be loaded. Counts and deadlines below cover available classrooms only.")}</p><button type="button" className="btn secondary small" onClick={resource.refresh}>{ui("Retry")}</button></div>}
      <section className="analytics-metrics" aria-label={ui("Assignment summary")}>
        {[
          { label: "To do", value: summary.open, detail: "Available activities", Icon: ClipboardList, tone: "violet" },
          { label: "Due within 7 days", value: summary.dueSoon, detail: "Upcoming deadlines", Icon: CalendarDays, tone: "amber" },
          { label: "Submitted", value: summary.submitted, detail: "Your completed submissions", Icon: CheckCircle2, tone: "teal" },
          { label: "Past deadline", value: summary.closed, detail: "Unsubmitted activities", Icon: Clock3, tone: "amber" },
        ].map(({ label, value, detail, Icon, tone }) => <article key={label} className="card analytics-metric" data-tone={tone}>
          <span className="analytics-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
          <div><span>{ui(label)}</span><strong>{value}</strong><small>{ui(detail)}</small></div>
        </article>)}
      </section>

      {directory.classrooms.length === 0 ? <section className="card analytics-card"><div className={styles.empty}>
        <GraduationCap size={34} aria-hidden="true" />
        <h3>{directory.pendingEnrollmentCount ? ui("Waiting for classroom approval") : ui("Join a classroom to get started")}</h3>
        <p className={styles.muted}>{directory.pendingEnrollmentCount ? ui("Your assigned work will appear once an instructor approves your enrollment.") : ui("Assignments, quizzes and private feedback from your instructors will appear here after enrollment.")}</p>
        <button type="button" className="btn primary" onClick={onOpenClassroomList}>{ui("Open My Classrooms")} <ArrowRight size={16} aria-hidden="true" /></button>
      </div></section> : <>
        {items.length > 0 && <div className={styles.overview}>
          <section className="card analytics-card" aria-label={ui("Next assignment")}>
            <div className="analytics-card-heading"><span className="analytics-icon"><CalendarDays size={21} aria-hidden="true" /></span><div><h3>{next?.dueAt ? ui("Next deadline") : ui("Next activity")}</h3><p>{ui("Across your enrolled classrooms")}</p></div></div>
            {next ? <>
              <h4 className={styles.nextTitle}>{next.title}</h4>
              <div className={styles.nextMeta}>
                <span><GraduationCap size={15} aria-hidden="true" /> {next.roomName} · {next.teacherName}</span>
                <span><CalendarDays size={15} aria-hidden="true" /> {dueLabel(next.dueAt)}</span>
                <span><Clock3 size={15} aria-hidden="true" /> {next.durationMinutes} {ui("minutes ·")} {next.count} {ui("questions")}</span>
              </div>
              <button type="button" className="btn primary" onClick={() => open(next)}>{ui("Open next assignment")} <ArrowRight size={16} aria-hidden="true" /></button>
            </> : <div className={styles.empty}><CheckCircle2 size={28} aria-hidden="true" /><h3>{ui("No available assignments")}</h3><p className={styles.muted}>{summary.closed ? ui("Some deadlines have passed. Check with your instructor.") : ui("You're up to date with your published coursework.")}</p></div>}
          </section>
          <section className="card analytics-card" aria-label={ui("Assignment completion")}>
            <div className="analytics-card-heading"><span className="analytics-icon"><CheckCircle2 size={21} aria-hidden="true" /></span><div><h3>{ui("Submission progress")}</h3><p>{ui("Published classroom activities")}</p></div></div>
            <div className={styles.ringLayout}>
              <CompletionRing submitted={summary.submitted} total={items.length} />
              <div className={styles.breakdown}>
                <div className={styles.summaryLine}><span>{ui("Submitted")}</span><strong>{summary.submitted}</strong></div>
                <div className={styles.summaryLine}><span>{ui("To do")}</span><strong>{summary.open}</strong></div>
                <div className={styles.summaryLine}><span>{ui("Past deadline")}</span><strong>{summary.closed}</strong></div>
                <div className={styles.summaryLine}><span>{ui("Total")}</span><strong>{items.length}</strong></div>
              </div>
            </div>
            <p className={styles.muted}>{ui("This measures completion, not SAT score or grade averages.")}</p>
          </section>
        </div>}

        <section className="card analytics-card" aria-label={ui("Assigned coursework")}>
          <div className={styles.heading}><div><h3>{ui("All classroom work")}</h3><p className={styles.muted}>{directory.classrooms.length} {ui("enrolled")} {directory.classrooms.length === 1 ? ui("classroom") : ui("classrooms")}</p></div><span className={styles.muted}>{filtered.length} {ui("of")} {items.length} {ui("activities")}</span></div>
          <div className={`analytics-segment ${styles.tabs}`} role="group" aria-label={ui("Assignment status")}>
            {(Object.keys(STATUS_LABELS) as AssignmentFilters["status"][]).map(status =>
              <button type="button" key={status} aria-pressed={filters.status === status} onClick={() => updateFilter("status", status)}>
                {STATUS_LABELS[status]} <span aria-hidden="true">· {countFor(status)}</span>
              </button>)}
          </div>
          <div className={styles.toolbar}>
            <label className={styles.search}><Search size={16} aria-hidden="true" /><input type="search" aria-label={ui("Search assignments")} placeholder={ui("Search by assignment, class or instructor")} value={filters.query} onChange={event => updateFilter("query", event.target.value)} /></label>
            {activeFilters && <button type="button" className="btn ghost small" onClick={resetFilters}>{ui("Clear filters")}</button>}
          </div>
          <div className={styles.filters}>
            <label className="field"><span>{ui("Classroom")}</span><select value={filters.roomId ?? ""} onChange={event => updateFilter("roomId", event.target.value || null)}>
              <option value="">{ui("All classrooms")}</option>{directory.classrooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
              {filters.roomId && !directory.classrooms.some(room => room.id === filters.roomId) && <option value={filters.roomId}>{ui("Previously selected classroom (unavailable)")}</option>}
            </select></label>
            <label className="field"><span>{ui("Activity type")}</span><select value={filters.kind} onChange={event => updateFilter("kind", event.target.value as AssignmentKind | "all")}>
              <option value="all">{ui("All activities")}</option><option value="assignment">{ui("Assignments")}</option><option value="quiz">{ui("Quizzes")}</option><option value="exam">{ui("Exams")}</option>
            </select></label>
            <label className="field"><span>{ui("Sort by")}</span><select value={filters.sort} onChange={event => updateFilter("sort", event.target.value as AssignmentSort)}>
              <option value="priority">{ui("To do & deadlines first")}</option><option value="newest">{ui("Newest published")}</option>
            </select></label>
          </div>
          {visible.length ? <div className={styles.list} aria-label={ui("Assignment results")}>
            {visible.map(item => <AssignmentRow key={item.roomId + ":" + item.id} item={item} now={now} onOpen={() => open(item)} />)}
          </div> : <div className={styles.empty}><ClipboardList size={30} aria-hidden="true" /><h3>{items.length ? ui("No matching assignments") : ui("No assignments published yet")}</h3><p className={styles.muted}>{items.length ? ui("Try a different classroom, status or search term.") : ui("New coursework will appear here when your instructor publishes it.")}</p>{activeFilters && <button type="button" className="btn secondary" onClick={resetFilters}>{ui("Clear filters")}</button>}</div>}
          {pageCount > 1 && <div className={styles.pageNav}>
            <button type="button" className="btn secondary small" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={16} aria-hidden="true" /> {ui("Previous")}</button>
            <span className={styles.muted}>{ui("Page")} {currentPage} {ui("of")} {pageCount}</span>
            <button type="button" className="btn secondary small" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>{ui("Next")} <ChevronRight size={16} aria-hidden="true" /></button>
          </div>}
        </section>
      </>}
      <p className={styles.muted}>{ui("Assignment deadlines are shown in your device's local time. Work is submitted and reviewed through the original classroom activity.")}</p>
    </>}
  </div>;
}
