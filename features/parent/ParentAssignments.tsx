"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import { BookOpen, ShieldCheck } from "lucide-react";
import type { ConsentLink } from "@/features/connections/types";

function timestamp(value: string | null) {
  if (!value) return "No deadline";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ParentAssignments({ child }: { child: ConsentLink }) {
  const { t: ui } = useInterfaceLanguage();
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");
  if (!child.shareAssignments)
    return (
      <section className="card role-operation-empty">
        <ShieldCheck size={26} />
        <h3>{ui("Assignment sharing is off")}</h3>
        <p>
          {child.name ?? "Your learner"} {ui("can share assignment summaries separately under Parent Connections in their student workspace.")}
        </p>
        <p className="muted">
          {ui("Assignment sharing covers titles, due dates and submission status. Numeric results also require score sharing. Answers and teacher notes stay with the learner.")}
        </p>
      </section>
    );
  const assignments = child.assignments ?? [];
  const filtered = assignments.filter(
    (item) =>
      (status === "all" || item.status === status) &&
      (item.title + " " + item.roomName)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <div className="family-stat-grid">
        <div className="card">
          <small>{ui("Classroom assignments")}</small>
          <strong>{assignments.length}</strong>
          <span>{ui("Published in enrolled classes")}</span>
        </div>
        <div className="card">
          <small>{ui("Submitted")}</small>
          <strong>
            {assignments.filter((item) => item.status === "submitted").length}
          </strong>
          <span>{ui("Saved classroom submissions")}</span>
        </div>
        <div className="card">
          <small>{ui("Pending")}</small>
          <strong>
            {assignments.filter((item) => item.status === "pending").length}
          </strong>
          <span>{ui("Not yet submitted")}</span>
        </div>
        <div className="card">
          <small>{ui("Overdue")}</small>
          <strong>
            {assignments.filter((item) => item.status === "overdue").length}
          </strong>
          <span>{ui("Deadline passed without submission")}</span>
        </div>
      </div>
      <section className="card family-insight">
        <h3>
          <BookOpen size={19} /> {child.name ?? "Your learner"}{ui("'s classroom work")}
        </h3>
        <p>
          {ui("These are instructor assignments and saved submission results. Personal study tasks are counted in Progress.")}
        </p>
        <div className="role-operation-section-head">
          <label className="field">
            <span>{ui("Find an assignment")}</span>
            <input
              type="search"
              value={query}
              placeholder={ui("Assignment or classroom")}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="field">
            <span>{ui("Submission status")}</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">{ui("All assignments")}</option>
              <option value="pending">{ui("Pending")}</option>
              <option value="overdue">{ui("Overdue")}</option>
              <option value="submitted">{ui("Submitted")}</option>
            </select>
          </label>
        </div>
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
                    ? ui("Submitted")
                    : item.status === "overdue"
                      ? ui("Overdue")
                      : ui("Pending")}
                </span>
              </div>
              <p>
                {ui("Due:")}{" "}
                <time dateTime={item.dueAt ?? undefined}>
                  {timestamp(item.dueAt)}
                </time>
              </p>
              {item.submittedAt && (
                <p>
                  {ui("Submitted:")}{" "}
                  <time dateTime={item.submittedAt}>
                    {timestamp(item.submittedAt)}
                  </time>
                </p>
              )}
              {item.accuracy !== null && (
                <p>
                  <strong>
                    {item.correct} / {item.total} {ui("correct (")}{item.accuracy}%)
                  </strong>
                </p>
              )}
            </article>
          ))}
          {!filtered.length && (
            <p className="role-operation-status">
              {assignments.length
                ? <>{ui("No assignments match these filters.")} <button type="button" className="btn ghost small" onClick={() => { setQuery(""); setStatus("all"); }}>{ui("Clear filters")}</button></>
                : ui("No assignments in the learner's approved classrooms yet.")}
            </p>
          )}
        </div>
        <p className="muted">
          {ui("The learner controls this permission. Question content, answers, private notes and teacher comments are not shared.")}
        </p>
      </section>
    </>
  );
}
