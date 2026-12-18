"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { Note } from "@/features/academy/shared";
import type { AssignmentKind, Difficulty } from "@/lib/academy";
import { MATH_CATEGORIES, RW_CATEGORIES } from "@/lib/core";
import { Plus } from "lucide-react";
import type { ClassroomsViewProps } from "./useClassroomsController";

export function AssignmentComposer({
  bankQuestionIds,
  section,
  assign,
  title,
  setTitle,
  description,
  setDescription,
  kind,
  setKind,
  setSection,
  difficulty,
  setDifficulty,
  count,
  setCount,
  duration,
  setDuration,
  withholdSolutions,setWithholdSolutions,releaseAt,setReleaseAt,
  dueAt,
  setDueAt,
  setCustomOpen,
  customOpen,
  customQuestions,
  customPrompt,
  setCustomPrompt,
  customOptions,
  setCustomOptions,
  customCorrect,
  setCustomCorrect,
  customExplanation,
  setCustomExplanation,
  customSection,
  setCustomSection,
  setCustomCategory,
  customCategory,
  saveCustom,
  rightsConfirmed,
  setRightsConfirmed,
  busy,
}: Pick<
  ClassroomsViewProps,
  | "bankQuestionIds"
  | "section"
  | "assign"
  | "title"
  | "setTitle"
  | "description"
  | "setDescription"
  | "kind"
  | "setKind"
  | "setSection"
  | "difficulty"
  | "setDifficulty"
  | "count"
  | "setCount"
  | "duration"
  | "setDuration"
  | "withholdSolutions" | "setWithholdSolutions" | "releaseAt" | "setReleaseAt"
  | "dueAt"
  | "setDueAt"
  | "setCustomOpen"
  | "customOpen"
  | "customQuestions"
  | "customPrompt"
  | "setCustomPrompt"
  | "customOptions"
  | "setCustomOptions"
  | "customCorrect"
  | "setCustomCorrect"
  | "customExplanation"
  | "setCustomExplanation"
  | "customSection"
  | "setCustomSection"
  | "setCustomCategory"
  | "customCategory"
  | "saveCustom"
  | "rightsConfirmed"
  | "setRightsConfirmed"
  | "busy"
>) {
  const { t: ui } = useInterfaceLanguage();
  return (
    <section className="card">
      <div className="card-title">
        <h3>{ui("Publish an activity")}</h3>
        <span className="tag lime">{ui("TEACHER")}</span>
      </div>
      <form onSubmit={assign} className="academy-stack">
        <label className="field">
          <span>{ui("Title")}</span>
          <input
            required
            minLength={3}
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={ui("Week 1 · R&W timed quiz")}
          />
        </label>
        <label className="field">
          <span>{ui("Instructions (optional)")}</span>
          <textarea
            value={description}
            maxLength={1200}
            rows={2}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <div className="academy-form-grid">
          <label className="field">
            <span>{ui("Type")}</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as AssignmentKind)}
            >
              <option value="assignment">{ui("Assignment")}</option>
              <option value="quiz">{ui("Session quiz")}</option>
              <option value="exam">{ui("Past-exam-style practice")}</option>
            </select>
          </label>
          <label className="field">
            <span>{ui("Section")}</span>
            <select
              value={section}
              onChange={(e) =>
                setSection(e.target.value as "rw" | "math" | "all")
              }
            >
              <option value="all">{ui("Mixed")}</option>
              <option value="rw">{ui("Reading & Writing")}</option>
              <option value="math">{ui("Math")}</option>
            </select>
          </label>
          <label className="field">
            <span>{ui("Difficulty")}</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            >
              <option value="all">{ui("All")}</option>
              <option value="easy">{ui("Easy")}</option>
              <option value="medium">{ui("Medium")}</option>
              <option value="hard">{ui("Hard")}</option>
            </select>
          </label>
          <label className="field">
            <span>{ui("Questions")}</span>
            <input
              type="number"
              min={1}
              max={40}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
            />
          </label>
          <label className="field">
            <span>{ui("Time limit (minutes)")}</span>
            <input
              type="number"
              min={1}
              max={180}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </label>
          <label className="field">
            <span>{ui("Due date (optional)")}</span>
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
            />
          </label>
          <label><input type="checkbox" style={{width:"auto"}} checked={withholdSolutions}
            onChange={e=>setWithholdSolutions(e.target.checked)}/> {ui("Show scores immediately and hold answer reviews")}</label>
          {withholdSolutions&&<label className="field">{ui("Release reviews at (leave blank for manual release)")}
            <input type="datetime-local" min={dueAt||undefined} value={releaseAt} onChange={e=>setReleaseAt(e.target.value)}/>
          </label>}
        </div>
        <button
          type="button"
          className="btn ghost"
          onClick={() => setCustomOpen(!customOpen)}
        >
          <Plus size={16} /> {ui("Add your own question (")}{customQuestions.length})
        </button>
        {customOpen && (
          <div className="academy-compose">
            <label className="field">
              <span>{ui("Question prompt")}</span>
              <textarea
                rows={3}
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
              />
            </label>
            {customOptions.map((v, i) => (
              <label className="field" key={i}>
                <span>{ui("Answer")} {String.fromCharCode(65 + i)}</span>
                <input
                  value={v}
                  onChange={(e) =>
                    setCustomOptions((old) =>
                      old.map((x, j) => (i === j ? e.target.value : x)),
                    )
                  }
                />
              </label>
            ))}
            <label className="field">
              <span>{ui("Correct answer")}</span>
              <select
                value={customCorrect}
                onChange={(e) => setCustomCorrect(Number(e.target.value))}
              >
                {[0, 1, 2, 3].map((i) => (
                  <option key={i} value={i}>
                    {String.fromCharCode(65 + i)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>{ui("Explanation")}</span>
              <textarea
                rows={2}
                value={customExplanation}
                onChange={(e) => setCustomExplanation(e.target.value)}
              />
            </label>
            <label className="field">
              <span>{ui("Section")}</span>
              <select
                value={customSection}
                onChange={(e) => {
                  const x = e.target.value as "rw" | "math";
                  setCustomSection(x);
                  setCustomCategory(
                    x === "rw" ? RW_CATEGORIES[0] : MATH_CATEGORIES[0],
                  );
                }}
              >
                <option value="rw">{ui("Reading & Writing")}</option>
                <option value="math">{ui("Math")}</option>
              </select>
            </label>
            <label className="field">
              <span>{ui("Topic")}</span>
              <select
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
              >
                {(customSection === "rw" ? RW_CATEGORIES : MATH_CATEGORIES).map(
                  (c) => (
                    <option key={c}>{c}</option>
                  ),
                )}
              </select>
            </label>
            <button
              className="btn secondary"
              type="button"
              onClick={saveCustom}
            >
              {ui("Add original question")}
            </button>
          </div>
        )}
        {bankQuestionIds.length > 0 && <p className="academy-answer good" role="status">{bankQuestionIds.length} {ui("saved")} {bankQuestionIds.length === 1 ? ui("question") : ui("questions")} {ui("selected from your question bank. Publishing saves a copy in this activity.")}</p>}
        {customQuestions.length > 0 && (
          <small className="muted">
            {customQuestions.length} {ui("teacher-written questions added. Remaining questions come from the original SAT Studio bank.")}
          </small>
        )}
        <label className="academy-check">
          <input
            type="checkbox"
            checked={rightsConfirmed}
            onChange={(e) => setRightsConfirmed(e.target.checked)}
          />{" "}
          {ui("I confirm these questions are original or licensed for use with my students.")}
        </label>
        <Note>
          {ui("Only publish your own questions or material you are authorized to redistribute. Official SAT exam questions are not automatically included.")}
        </Note>
        <button
          disabled={busy || !rightsConfirmed}
          type="submit"
          className="btn primary"
        >
          <Plus size={15} /> {busy ? ui("Publishing…") : ui("Publish to class")}
        </button>
      </form>
    </section>
  );
}
