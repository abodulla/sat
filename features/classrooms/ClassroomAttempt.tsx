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
  chooseAnswer,
  answerSaveError,
  answerSavesPending,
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
  | "chooseAnswer"
  | "answerSaveError"
  | "answerSavesPending"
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
          {Object.values(responses).filter(value=>Number.isInteger(value)&&value>=0).length}
          {" "}/ {activity.questions.length} answered
        </span>
        <span className="muted" role="status">
          {answerSaveError?"Some answers not yet saved":answerSavesPending>0?"Saving quiz answers…":"Answers saved as you work"}
        </span>
        <span className={`academy-clock ${remaining < 60 ? "danger" : ""}`}>
          <Timer size={16} /> {secs(remaining)}
        </span>
      </div>
      {answerSaveError && <div className="notice" role="alert">
        {answerSaveError} Any answer you submit before the deadline is still
        sent with the final submission.
      </div>}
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
                onClick={() => chooseAnswer(q.id,j)}
                disabled={remaining === 0 || busy}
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
          Answers are privately saved on the server and restored if you reopen this activity. Unanswered questions count incorrect. The timer continues after refresh.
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
