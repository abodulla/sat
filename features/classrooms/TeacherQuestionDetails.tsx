"use client";
import { useState } from "react";
import type {
  QuestionDiagram,
  TeacherQuestion,
} from "@/lib/domain/teacher-bank";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { request } from "@/lib/client/api";
import {
  ClassroomQuestionPreview,
  QuestionDrawing,
} from "./ClassroomQuestionPreview";

export function DiagramFields({
  value,
  onChange,
}: {
  value?: QuestionDiagram;
  onChange: (diagram?: QuestionDiagram) => void;
}) {
  const [coordinates, setCoordinates] = useState(
    () => value?.points.map((p) => p.join(",")).join(" ") ?? "",
  );
  if (!value)
    return (
      <button
        type="button"
        className="btn secondary small"
        onClick={() => {
          setCoordinates("");
          onChange({ points: [], alt: "" });
        }}
      >
        Add diagram
      </button>
    );
  return (
    <fieldset className="academy-stack" style={{ minWidth: 0 }}>
      <legend>Coordinate diagram</legend>
      <label className="field">
        <span>Points in order</span>
        <small>
          Join 2–32 points on a 0–100 grid. Each square is 10 units. Repeat the
          first point to close the shape.
        </small>
        <input
          value={coordinates}
          maxLength={300}
          placeholder="10,10 90,10 10,70 10,10"
          required
          onChange={(event) => {
            const text = event.target.value;
            setCoordinates(text);
            const pairs = text.trim().split(/\s+/);
            const valid =
              pairs.length >= 2 &&
              pairs.length <= 32 &&
              pairs.every(
                (pair) =>
                  /^\d{1,3},\d{1,3}$/.test(pair) &&
                  pair.split(",").every((n) => Number(n) <= 100),
              );
            event.target.setCustomValidity(
              valid
                ? ""
                : "Use whole x,y pairs separated by spaces. Each coordinate must be from 0 to 100.",
            );
            const points = valid
              ? pairs.map(
                  (pair) => pair.split(",").map(Number) as [number, number],
                )
              : [];
            onChange({ ...value, points });
          }}
        />
      </label>
      <label className="field">
        <span>Diagram description</span>
        <input
          required
          minLength={5}
          maxLength={280}
          value={value.alt}
          onChange={(event) => onChange({ ...value, alt: event.target.value })}
        />
      </label>
      {value.points.length > 1 && <QuestionDrawing diagram={value} />}
      <button
        type="button"
        className="btn ghost small"
        onClick={() => onChange()}
      >
        Remove diagram
      </button>
    </fieldset>
  );
}

function Revision({ question: q }: { question: TeacherQuestion }) {
  return (
    <article
      className="academy-stack"
      style={{ minWidth: 0, overflowWrap: "anywhere" }}
    >
      <strong>
        Version {q.version} · {q.status}
      </strong>
      <small>
        {new Date(q.updatedAt).toLocaleString("en-US")} ·{" "}
        {q.section === "math" ? "Math" : "Reading & Writing"}
      </small>
      <p>
        {[
          q.category,
          SAT_SKILLS.find((s) => s.id === q.skill)?.label,
          q.difficulty,
          q.collection,
          ...q.tags,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {q.passage && <p>{q.passage}</p>}
      <p>{q.prompt}</p>
      {q.diagram && <QuestionDrawing diagram={q.diagram} />}
      {q.options.length > 0 && (
        <ol type="A">
          {q.options.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ol>
      )}
      <strong>Answer key · {q.numericAnswer ?? q.options[q.correct]}</strong>
      <p>{q.explanation}</p>
      <small>{[q.rights, q.source].filter(Boolean).join(" · ")}</small>
    </article>
  );
}

export function TeacherQuestionDetails({
  question,
}: {
  question: TeacherQuestion;
}) {
  const [prior, setPrior] = useState<TeacherQuestion>();
  const [version, setVersion] = useState(question.version - 1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function compare() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        id: question.id,
        version: String(version),
      });
      const result = await request<{ question: TeacherQuestion }>(
        "/api/question-bank?" + params,
      );
      setPrior(result.question);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  return (
    <>
      <details>
        <summary>Student preview</summary>
        <ClassroomQuestionPreview
          q={question}
          title="Preview only · responses are not saved"
        />
      </details>
      {question.version > 1 && (
        <details>
          <summary>Compare versions</summary>
          <div className="academy-row" style={{ flexWrap: "wrap" }}>
            <label className="field">
              <span>Earlier version</span>
              <input
                type="number"
                min={1}
                max={question.version - 1}
                value={version || ""}
                disabled={loading}
                onChange={(event) => {
                  setVersion(Number(event.target.value));
                  setPrior(undefined);
                  setError("");
                }}
              />
            </label>
            <button
              type="button"
              className="btn secondary small"
              onClick={() => void compare()}
              disabled={
                loading ||
                !Number.isInteger(version) ||
                version < 1 ||
                version >= question.version
              }
            >
              {loading ? "Loading…" : "Compare with current"}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          {prior && (
            <div className="academy-form-grid">
              <Revision question={prior} />
              <Revision question={question} />
            </div>
          )}
        </details>
      )}
    </>
  );
}
