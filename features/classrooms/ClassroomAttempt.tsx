"use client";
import { Head, Note, secs } from "@/features/academy/shared";
import { CheckCircle2, Timer } from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";
export function ClassroomAttempt({
  title,
  activity,
  description,
  kind,
  responses,
  remaining,
  section,
  difficulty,
  setResponses,
  submit,
  busy,
}: Pick<
  ClassroomsViewProps,
  | "title"
  | "activity"
  | "description"
  | "kind"
  | "responses"
  | "remaining"
  | "section"
  | "difficulty"
  | "setResponses"
  | "submit"
  | "busy"
> & { activity: NonNullable<ClassroomsViewProps["activity"]> }) {
  return (
    <>
      <Head
        title={activity.assignment.title}
        description={`${activity.assignment.kind.toUpperCase()} · ${activity.questions.length} questions · ${activity.assignment.durationMinutes} minute limit`}
      />
      <div className="academy-row" style={{ marginBottom: 18 }}>
        <span className="tag">
          {Object.keys(responses).length} / {activity.questions.length} answered
        </span>
        <span className={`academy-clock ${remaining < 60 ? "danger" : ""}`}>
          <Timer size={16} /> {secs(remaining)}
        </span>
      </div>
      {activity.questions.map((q, i) => (
        <section className="card academy-question" key={q.id}>
          <div className="academy-row">
            <span className="tag">
              Question {i + 1} · {q.category}
            </span>
            <span className="muted">{q.difficulty}</span>
          </div>
          {q.passage && <div className="passage">{q.passage}</div>}
          <h3>{q.prompt}</h3>
          <div className="academy-choices">
            {q.options.map((option, j) => (
              <button
                key={j}
                className={`option ${responses[q.id] === j ? "selected" : ""}`}
                onClick={() => setResponses((x) => ({ ...x, [q.id]: j }))}
                disabled={remaining === 0}
              >
                <span className="option-letter">
                  {String.fromCharCode(65 + j)}
                </span>
                {option}
              </button>
            ))}
          </div>
        </section>
      ))}
      <div className="card academy-row">
        <span className="muted">
          Unanswered questions are counted incorrect. Timer runs on the server,
          including after refresh.
        </span>
        <button
          className="btn primary"
          onClick={submit}
          disabled={busy || remaining === 0}
        >
          Submit answers <CheckCircle2 size={16} />
        </button>
      </div>
      {remaining === 0 && (
        <Note>
          This attempt expired. Ask your teacher to assign a new session.
        </Note>
      )}
    </>
  );
}
