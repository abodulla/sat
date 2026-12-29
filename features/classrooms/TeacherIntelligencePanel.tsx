"use client";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import type { classLearningReport } from "@/lib/domain/class-learning-report";
import { percent, type Counts } from "@/lib/domain/student-analytics";
import "./class-learning.css";
import { classroomSupportSuggestions } from "@/lib/domain/classroom-support";
import type { RoomDetail } from "./types";

type Props = { room: RoomDetail; accountId: string | null };
const rate = (counts: Counts) =>
  counts.total
    ? counts.correct + "/" + counts.total + " · " + percent(counts) + "%"
    : "No grades";
const proportion = (n: number, total: number) =>
  total
    ? n + "/" + total + " · " + Math.round((100 * n) / total) + "%"
    : "No eligible work";
export function TeacherIntelligencePanel({ room, accountId }: Props) {
  if (room.role !== "teacher" || !accountId) return null;
  return (
    <LearningReport
      key={accountId + ":" + room.id}
      initial={room}
      accountId={accountId}
    />
  );
}

function LearningReport({
  initial,
  accountId,
}: {
  initial: RoomDetail;
  accountId: string;
}) {
  type Report = ReturnType<typeof classLearningReport> & { mode?: string };
  const [result, setResult] = useState<{ room: RoomDetail; report: Report }>();
  const [reload, setReload] = useState(0);
  const [details, setDetails] = useState(false);
  const [error, setError] = useState("");
  const [student, setStudent] = useState("");
  const rosterSearch = useRef<HTMLInputElement>(null);
  const [rosterQuery, setRosterQuery] = useState("");
  const [overdueOnly, setOverdueOnly] = useState(false);
  useEffect(() => {
    let generation = 0;
    const refresh = async () => {
      const id = ++generation;
      try {
        const report = await request<Report>(
          "/api/classrooms/" +
            initial.id +
            "/learning-report?attempts=" +
            Number(details),
          "GET",
          undefined,
          { accountId, timeoutMs: 10000 },
        );
        if (id === generation) {
          setResult({ room: initial, report });
          setError("");
        }
      } catch (e) {
        if (id === generation) {
          setResult(undefined);
          setError(
            e instanceof Error ? e.message : "Class results are unavailable.",
          );
        }
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 60000);
    return () => {
      generation++;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [initial, accountId, reload, details]);
  function refresh(show: boolean) {
    setResult(undefined);
    setError("");
    setDetails(show);
    setReload((v) => v + 1);
  }
  if (error)
    return (
      <div className="card">
        <p role="alert">{error}</p>
        <button className="btn secondary" onClick={() => refresh(details)}>
          Retry report
        </button>
        {details && (
          <button className="btn secondary" onClick={() => refresh(false)}>
            Back to summary
          </button>
        )}
      </div>
    );
  if (result?.room !== initial)
    return <p role="status">Checking current classroom access…</p>;
  const report = result.report;
  const insights = report.overview;
  const selected = insights.students.find((member) => member.id === student);
  const missingStudent = Boolean(student && !selected);
  const attempts = missingStudent ? [] : report.attempts.filter(
    (attempt) => !student || attempt.studentId === student,
  );
  const query = rosterQuery.trim().toLowerCase();
  const roster = insights.students.filter((member) =>
    (!overdueOnly || member.overdue > 0) && member.name.toLowerCase().includes(query),
  );
  // An excused or unassigned learner has no activity to start.
  const suggestions = classroomSupportSuggestions(roster.filter((member) => member.assigned > 0));
  return (
    <section
      className="card teaching-insights class-results"
      aria-label="Classroom results"
    >
      <div className="card-title">
        <h3>Classroom results</h3>
      </div>
      <div className="class-learning-report">
        <p className="muted">
          Completion counts finished activities. Participation counts learners
          who started or submitted. Accuracy counts graded questions, including
          skips, in the latest released submissions.
        </p>
        <div className="class-learning-grid">
          <article>
            <span>Completion</span>
            <strong>{proportion(report.completed, report.assigned)}</strong>
          </article>
          <article>
            <span>Participation</span>
            <strong>
              {proportion(report.participants, report.population)}
            </strong>
          </article>
          <article>
            <span>Question accuracy</span>
            <strong>{rate(report.accuracy)}</strong>
          </article>
          <article>
            <span>Need a check-in</span>
            <strong>
              {insights.studentsNeedingSupport} of {insights.enrolled}
            </strong>
          </article>
        </div>
        <p>
          {report.assigned - report.completed} outstanding, including{" "}
          {report.incomplete} incomplete · {report.withheld} completed without
          released grades.
        </p>
        {report.mode === "ai" && (
          <p className="muted">
            From this class ·{" "}
            {report.accuracy.total
              ? `The ${report.accuracy.total} graded questions come from ${insights.totalSubmissions - report.withheld} released submissions. Learners with more graded questions contribute more to class accuracy. Check individual attempts before assigning follow-up work.`
              : "Wait for released answers before drawing conclusions about skills."}
          </p>
        )}
        <h4>Section and skill accuracy</h4>
        <p>Reading & Writing · {rate(report.sections.rw)}</p>
        <p>Math · {rate(report.sections.math)}</p>
        {report.skills.map(([label, counts]) => (
          <p key={label}>
            {label} · {rate(counts)}
          </p>
        ))}
        {!report.skills.length && (
          <p>No skill-tagged questions available yet.</p>
        )}
        <details>
          <summary>Initial and follow-up performance</summary>
          <p>
            First and latest independent answers on different questions for the
            same learner and skill, within this class. A comparison cannot
            establish what caused a change.
          </p>
          {report.comparisons.map((row) => (
            <p key={row.label}>
              {row.label} · {row.learners} matched · {rate(row.initial)} →{" "}
              {rate(row.followUp)}
            </p>
          ))}
          {!report.comparisons.length && (
            <p>Another independent check on a matching skill is needed.</p>
          )}
        </details>
        <div className="class-learning-controls">
          <button
            className="btn secondary small"
            onClick={() => refresh(details)}
          >
            Refresh results
          </button>
          <button
            className="btn secondary small"
            aria-expanded={details}
            onClick={() => refresh(!details)}
          >
            {details ? "Hide supporting attempts" : "View supporting attempts"}
          </button>
        </div>
        {details && (
          <section aria-label="Supporting attempts">
            <label>
              Filter attempts by learner
              <select
                value={student}
                onChange={(e) => setStudent(e.target.value)}
              >
                <option value="">All enrolled learners</option>
                {missingStudent && <option value={student} disabled>Learner unavailable</option>}
                {insights.students.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            {selected && <p role="status" style={{overflowWrap:"anywhere"}}>{selected.name}</p>}
            {missingStudent ? (
              <p role="status">This learner is no longer in the report. Select another learner or All enrolled learners.</p>
            ) : !attempts.length && <p>No released attempts for this selection.</p>}
            {attempts.map((s) => (
                <details key={s.id}>
                  <summary>
                    {s.name} · {s.title} · {rate(s)} ·{" "}
                    {new Date(s.date).toLocaleString("en-US", {
                      timeZone: "UTC",
                    })}{" "}
                    UTC
                  </summary>
                  <p>Attempt {s.id}</p>
                  {s.answers.map((q) => (
                    <article key={q.number}>
                      <strong>
                        {q.number}. {q.label} ·{" "}
                        {q.correct
                          ? "Correct"
                          : q.answer
                            ? "Incorrect"
                            : "Skipped"}
                      </strong>
                      <p>{q.prompt}</p>
                      <p>Response · {q.answer || "No response"}</p>
                    </article>
                  ))}
                </details>
              ))}
          </section>
        )}
      </div>
      <h4>Topic accuracy</h4>
      {insights.topics.length ? (
        <div className="academy-stack">
          <p className="muted">
            Up to six topics with at least three graded answers each, lowest
            accuracy first.
          </p>
          {insights.topics.slice(0, 6).map((t) => (
            <div key={t.section + t.category} className="academy-row">
              <span>
                {t.category}{" "}
                <small className="muted">
                  ({t.section === "rw" ? "Reading & Writing" : "Math"})
                </small>
              </span>
              <strong>
                {t.accuracy}% · {t.attempted} answers
              </strong>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted">
          A topic appears after three graded answers.
        </p>
      )}
      <div className="hr" />
      <h4>Student support overview</h4>
      {!insights.students.length ? (
        <p className="muted">
          Approve enrollment to see each learner’s assigned work and released grades.
        </p>
      ) : (
        <>
          <div className="class-roster-filters" role="group" aria-label="Filter student support overview">
            <label className="field">
              Find a student in the overview
              <input ref={rosterSearch} type="search" value={rosterQuery} onChange={(event) => setRosterQuery(event.target.value)} />
            </label>
            <label>
              <input type="checkbox" checked={overdueOnly} onChange={(event) => setOverdueOnly(event.target.checked)} />
              Overdue work only
            </label>
            <button type="button" className="btn ghost small"
              disabled={!rosterQuery && !overdueOnly}
              onClick={() => {
                setRosterQuery("");
                setOverdueOnly(false);
                rosterSearch.current?.focus();
              }}>
              Reset overview
            </button>
          </div>
          <p role="status" className="muted">
            {roster.length
              ? `Showing ${roster.length} of ${insights.students.length} ${insights.students.length === 1 ? "student" : "students"}`
              : "No students match these filters. Try another name or reset the overview."}
          </p>
          {roster.length > 0 && <div
            className="teaching-results-table class-results-roster"
            tabIndex={0}
            role="region"
            aria-label="Student support overview"
          >
            <table aria-label="Student results">
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Accuracy</th>
                  <th scope="col">Due work</th>
                  <th scope="col">Review focus</th>
                </tr>
              </thead>
              <tbody>
                {roster.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.name}</th>
                    <td>
                      <span aria-hidden="true">Submitted</span>
                      {s.assigned ? `${s.submitted}/${s.assigned}` : "No assigned work"}
                    </td>
                    <td>
                      <span aria-hidden="true">Accuracy</span>
                      {s.accuracy === null ? "No released grades" : s.accuracy + "%"}
                    </td>
                    <td>
                      <span aria-hidden="true">Due work</span>
                      {s.overdue ? s.overdue + " overdue" : "None overdue"}
                    </td>
                    <td>
                      <span aria-hidden="true">Review focus</span>
                      {s.weakestSkill ?? (s.needsAttention ? "Check in" : "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
        </>
      )}
      {suggestions.length > 0 && (
        <details>
          <summary>Suggested follow-ups ({suggestions.length})</summary>
          <p className="muted">
            Check the student’s work and circumstances before acting on a
            suggestion.
          </p>
          <div className="academy-stack" style={{ marginTop: 12 }}>
            {suggestions.map((item) => (
              <div
                key={item.studentId + ":" + item.reason}
                className="academy-question"
              >
                <div
                  className="academy-row"
                  style={{ gap: 10, flexWrap: "wrap" }}
                >
                  <strong>{item.studentName}</strong>
                  <span className="tag">
                    {item.severity === "action"
                      ? "FOLLOW UP"
                      : item.severity === "observe"
                        ? "CHECK IN"
                        : "CELEBRATE"}
                  </span>
                </div>
                <p style={{ margin: "6px 0", fontSize: 12 }}>{item.reason}</p>
                <p className="muted" style={{ fontSize: 12, lineHeight: 1.65 }}>
                  Next step: {item.nextStep}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}
      <div className="hr" />
      <h4>Assignment completion</h4>
      {insights.assignments.map((a) => (
        <div className="academy-topic" key={a.id}>
          <div className="academy-row">
            <span>{a.title}</span>
            <span>
              {a.submitted}/{a.enrolled} submitted ·{" "}
              {a.averageAccuracy === null
                ? "No graded answers"
                : a.averageAccuracy + "% correct"}
            </span>
          </div>
          <div className="academy-progress">
            <span style={{ width: a.completionPercent + "%" }} />
          </div>
        </div>
      ))}
      {!insights.assignments.length && (
        <p className="muted">Publish an assignment to track completion.</p>
      )}
    </section>
  );
}
