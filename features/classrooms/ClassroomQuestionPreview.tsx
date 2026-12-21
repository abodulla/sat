"use client";
import { useId } from "react";
import type { QuestionDiagram } from "@/lib/domain/teacher-bank";
import type { PublicQuestion } from "./types";

export function QuestionDrawing({ diagram }: { diagram: QuestionDiagram }) {
  const grid = useId();
  return (
    <figure style={{ margin: "14px 0", maxWidth: 280 }}>
      <svg
        viewBox="-4 -4 108 108"
        role="img"
        aria-label={diagram.alt || "Draft diagram"}
        style={{ display: "block", width: "100%", color: "inherit" }}
      >
        <defs>
          <pattern
            id={grid}
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 10 0 H 0 V 10"
              fill="none"
              stroke="currentColor"
              opacity=".22"
              strokeWidth=".5"
            />
          </pattern>
        </defs>
        <rect width="100" height="100" fill={`url(#${grid})`} />
        <path
          d="M 0 0 V 100 H 100"
          fill="none"
          stroke="currentColor"
          opacity=".45"
          strokeWidth=".65"
        />
        <polyline
          points={diagram.points.map(([x, y]) => x + "," + (100 - y)).join(" ")}
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.2"
          fill="none"
        />
        {diagram.points.map(([x, y], i) => (
          <circle key={i} cx={x} cy={100 - y} r="1.6" fill="currentColor" />
        ))}
      </svg>
      <figcaption className="muted">{diagram.alt}</figcaption>
    </figure>
  );
}

export type PreviewQuestion = Pick<
  PublicQuestion,
  "passage" | "prompt" | "options" | "diagram" | "answerType"
>;
export function ClassroomQuestionPreview({
  q,
  title,
}: {
  q: PreviewQuestion;
  title: string;
}) {
  const group = useId();
  return (
    <fieldset
      style={{ minWidth: 0, marginBlock: 12, overflowWrap: "anywhere" }}
    >
      <legend>{title}</legend>
      {q.passage && <p>{q.passage}</p>}
      <strong>{q.prompt}</strong>
      {q.diagram && <QuestionDrawing diagram={q.diagram} />}
      {q.answerType === "numeric" ? (
        <label className="field">
          <span>Numeric answer</span>
          <input maxLength={40} autoComplete="off" />
        </label>
      ) : (
        q.options.map((v, j) => (
          <label key={j} style={{ display: "block", paddingBlock: 6 }}>
            <input type="radio" name={group} />
            {" " + v}
          </label>
        ))
      )}
    </fieldset>
  );
}
