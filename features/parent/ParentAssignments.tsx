"use client";
import {DateInput} from "@/components/molecules/DateInput";
import { useRef, useState } from "react";
import { BookOpen, ShieldCheck } from "lucide-react";
import type { ConsentLink } from "@/features/connections/types";
import type { ParentAssignmentSummary } from "@/lib/domain/consent-summaries";

function submitted(item: ParentAssignmentSummary) {
  return item.status === "submitted" || item.status === "late";
}

function timestamp(value: string) {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function ParentAssignments({ child }: { child: ConsentLink }) {
  const [status, setStatus] = useState("all");
  const [until,setUntil]=useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [dateReset, setDateReset] = useState(0);
  const [invalidDate, setInvalidDate] = useState(false);
  function clearFilters() {
    setQuery("");
    searchField.current?.focus();
    setStatus("all");
    setUntil("");
    setInvalidDate(false);
    setDateReset(value => value + 1);
  }
  if (!child.shareAssignments)
    return (
      <section className="card role-operation-empty">
        <ShieldCheck size={26} />
        <h3>Assignment sharing is off</h3>
        <p>
          {child.name ?? "Your learner"} can share assignment summaries
          separately under Parent Connections in their student workspace.
        </p>
        <p className="muted">
          Assignment sharing covers class names, titles, due dates, submission times, status and released feedback summaries. Numeric results also require score sharing. Answers and teacher notes stay with the learner.
        </p>
      </section>
    );
  const assignments = child.assignments ?? [];
  const deadline = until ? new Date(until + "T23:59:59.999").getTime() : null;
  const search = query.trim().toLowerCase();
  const filtered = invalidDate ? [] : assignments.filter((item) => {
    if (deadline !== null && !(item.dueAt && Date.parse(item.dueAt) <= deadline)) return false;
    if (!(item.title + " " + item.roomName).toLowerCase().includes(search)) return false;
    if (status === "submitted") return submitted(item);
    if (status === "on-time") return item.status === "submitted";
    return status === "all" || item.status === status;
  });
  return (
    <>
      {assignments.length > 0 && (
        <div className="family-stat-grid assignment-totals">
          <div className="card">
            <small>Classroom assignments</small>
            <strong>{assignments.length}</strong>
          </div>
          <div className="card">
            <small>Submitted</small>
            <strong>{assignments.filter(submitted).length}</strong>
          </div>
          <div className="card">
            <small>Pending</small>
            <strong>
              {assignments.filter((item) => item.status === "pending").length}
            </strong>
          </div>
          <div className="card">
            <small>Overdue</small>
            <strong>
              {assignments.filter((item) => item.status === "overdue").length}
            </strong>
          </div>
        </div>
      )}
      <section className="card family-insight">
        <h3>
          <BookOpen size={19} /> {child.name ?? "Your learner"}'s classroom work
        </h3>
        <div className="family-filters" role="group" aria-label="Assignment filters">
          <label className="field">
            <span>Find an assignment</span>
            <input
              ref={searchField} type="search"
              value={query}
              placeholder="Assignment or classroom"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Submission status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All assignments</option>
              <option value="pending">Pending</option>
              <option value="overdue">Overdue</option>
              <option value="submitted">Submitted (including late)</option>
              <option value="on-time">Submitted on time</option>
              <option value="late">Late</option>
              <option value="missing">Missing</option>
              <option value="excused">Excused</option>
              <option value="incomplete">Incomplete</option>
              <option value="ungraded">Ungraded</option>
              <option value="saved">Saved</option>
            </select>
          </label>
          <label className="field">
            <span>Due by</span>
            <DateInput key={dateReset} aria-label="Due by" value={until}
              onChange={setUntil} onInvalidChange={setInvalidDate} />
          </label>
          <button type="button" className="btn ghost small" onClick={clearFilters}
            disabled={!query && status === "all" && !until && !invalidDate}>
            Clear filters
          </button>
        </div>
        {until && !invalidDate && (
          <p className="muted">Due by includes the selected day in your time zone. Clear the date to include work without a deadline.</p>
        )}
        {filtered.length > 0 && (
          <p role="status">Showing {filtered.length} of {assignments.length} assignments</p>
        )}
        <div className="role-operation-cards">
          {filtered.map((item) => (
            <article
              className="card consent-link-card"
              key={item.roomId + ":" + item.assignmentId}
            >
              <div className="role-operation-section-head">
                <div>
                  <h4>{item.title}</h4>
                  <p>
                    {item.roomName} · {item.kind}
                  </p>
                </div>
                <span
                  className={
                    "tag " +
                    (item.status === "submitted"
                      ? "lime"
                      : item.status === "overdue"
                        ? "amber"
                        : "")
                  }
                >
                  {item.status === "submitted"
                    ? "Submitted"
                    : item.status === "overdue"
                      ? "Overdue"
                      : item.status[0].toUpperCase()+item.status.slice(1)}
                </span>
              </div>
              <p>
                {item.dueAt
                  ? <>Due <time dateTime={item.dueAt}>{timestamp(item.dueAt)}</time></>
                  : "No deadline"}
              </p>
              {item.extended&&<p>Individual extension applied</p>}{item.summary&&<p>Released feedback · {item.summary}</p>}{item.submittedAt && (
                <p>
                  Submitted{" "}
                  <time dateTime={item.submittedAt}>
                    {timestamp(item.submittedAt)}
                  </time>
                </p>
              )}
              {item.submittedAt && item.accuracy === null && (
                <p>Results are private or awaiting release.</p>
              )}
              {item.accuracy !== null && (
                <p>
                  <strong>
                    {item.correct} / {item.total} correct ({item.accuracy}%)
                  </strong>
                </p>
              )}
            </article>
          ))}
          {!invalidDate && !filtered.length && (
            <p className="role-operation-status" role="status">
              {assignments.length
                ? "No assignments match these filters."
                : "No assignments in the learner's approved classrooms yet."}
            </p>
          )}
        </div>
        <p className="muted">
          The learner controls this permission. Question content, answers, private notes and private teacher comments are not shared.
        </p>
      </section>
    </>
  );
}
