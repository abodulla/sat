"use client";
import { useMemo } from "react";
import { teacherIntelligence } from "@/lib/domain/teacher-intelligence";
import { classroomSupportSuggestions } from "@/lib/domain/classroom-support";
import type { RoomDetail } from "./types";

export function TeacherIntelligencePanel({ room }: { room: RoomDetail }) {
  const insights = useMemo(() => teacherIntelligence(room), [room]);
  const suggestions = useMemo(
    () => classroomSupportSuggestions(insights.students),
    [insights.students],
  );
  if (room.role !== "teacher") return null;
  return (
    <section
      className="card teaching-insights class-results"
      aria-label="Classroom results"
    >
      <div className="card-title">
        <h3>Classroom results</h3>
      </div>
      <p className="muted">
        Accuracy uses each learner’s latest graded submission per activity.
        Missing work is tracked separately.
      </p>
      <div className="academy-metrics">
        <div>
          <span className="muted">Enrolled learners</span>
          <strong style={{ display: "block", fontSize: 24 }}>
            {insights.enrolled}
          </strong>
        </div>
        <div>
          <span className="muted">Submissions</span>
          <strong style={{ display: "block", fontSize: 24 }}>
            {insights.totalSubmissions}
          </strong>
        </div>
        <div>
          <span className="muted">Need a check-in</span>
          <strong style={{ display: "block", fontSize: 24 }}>
            {insights.studentsNeedingSupport}
          </strong>
        </div>
      </div>
      <h4>Topic accuracy</h4>
      {insights.topics.length ? (
        <div className="academy-stack">
          <p className="muted">Up to six topics with at least three graded answers each, lowest accuracy first.</p>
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
          A topic appears here after three graded answers in that topic.
        </p>
      )}
      <div className="hr" />
      <h4>Student support overview</h4>
      {!insights.students.length ? (
        <p className="muted">
          Approve students to begin tracking classroom learning.
        </p>
      ) : (
        <div className="teaching-results-table class-results-roster" tabIndex={0} role="region" aria-label="Student support overview">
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
              {insights.students.map((s) => (
                <tr key={s.id}>
                  <th scope="row">{s.name}</th>
                  <td>
                    <span aria-hidden="true">Submitted</span>
                    {s.submitted}/{s.assigned}
                  </td>
                  <td>
                    <span aria-hidden="true">Accuracy</span>
                    {s.accuracy === null ? "No answers yet" : s.accuracy + "%"}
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
        </div>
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
