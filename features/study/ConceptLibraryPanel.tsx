"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, CheckCircle2, ChevronRight, RotateCcw, Search, Target } from "lucide-react";
import { SectionHeading } from "@/components/ui/StudioUI";
import {
  CONCEPT_LESSONS,
  conceptLessonSkill,
  gradeConceptLesson,
  updateConceptProgress,
  type ConceptLesson,
  type ConceptProgress,
} from "@/lib/domain/concepts";
import type { PracticeSetup } from "@/features/studio/model";
import type { Data } from "@/lib/domain/types";

type Props = {
  data: Data;
  onChange: (update: (previous: Data) => Data) => void;
  onToast: (message: string, error?: boolean) => void;
  onFocus: (category: string, count: number, freshOnly: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
  initialFocus?: {lessonId:string;version:number}|null;
};

function LessonCheck({
  lesson,
  progress,
  onResult,
}: {
  lesson: ConceptLesson;
  progress?: ConceptProgress;
  onResult: (score: number) => void;
}) {
  const [answers, setAnswers] = useState<readonly [number, number]>([-1, -1]);
  const [graded, setGraded] = useState<ReturnType<typeof gradeConceptLesson> | null>(null);

  const allAnswered = answers.every((answer) => answer >= 0);
  const submit = () => {
    if (!allAnswered || graded) return;
    const result = gradeConceptLesson(lesson, answers);
    setGraded(result);
    onResult(result.score);
  };

  return (
    <section className="concept-checks" aria-label="Learning checks">
      <div className="concept-checks-head">
        <h3>Check your understanding</h3>
        <span className="tag">2 PRACTICE QUESTIONS</span>
      </div>
      <p className="muted">
        Answer both questions to check this rule. Get both correct to mark this lesson as completed.
        You can retry without losing earlier progress.
      </p>
      {lesson.checks.map((check, index) => (
        <fieldset key={index} className="concept-question">
          <legend><strong>{index + 1}. {check.prompt}</strong></legend>
          <div className="concept-options">
            {check.options.map((option, choice) => (
              <button
                key={choice}
                type="button"
                className={`concept-option ${answers[index] === choice ? "selected" : ""} ${graded && check.correct === choice ? "correct" : ""} ${graded && answers[index] === choice && !graded.correct[index] ? "incorrect" : ""}`}
                aria-pressed={answers[index] === choice}
                disabled={Boolean(graded)}
                onClick={() => setAnswers((current) =>
                  index === 0 ? [choice, current[1]] : [current[0], choice],
                )}
              >
                <span className="concept-letter">{String.fromCharCode(65 + choice)}</span>
                {option}
              </button>
            ))}
          </div>
          {graded && (
            <div className={`concept-feedback ${graded.correct[index] ? "success" : "needs-review"}`} role="status">
              <strong>{graded.correct[index] ? "Correct" : "Review this rule"}</strong>
              <p>{check.explanation}</p>
            </div>
          )}
        </fieldset>
      ))}
      <div className="concept-check-actions">
        {!graded ? (
          <button type="button" className="btn primary" disabled={!allAnswered} onClick={submit}>
            Check answers
          </button>
        ) : (
          <>
            <div className="concept-score" role="status">
              <CheckCircle2 size={18} />
              <strong>{graded.score} / 2 correct</strong>
              <span className="muted">{graded.score === 2 ? "Lesson completed" : "Review the explanations and try again"}</span>
            </div>
            <button type="button" className="btn secondary" onClick={() => {setAnswers([-1, -1]); setGraded(null);}}>
              <RotateCcw size={16} /> Try again
            </button>
          </>
        )}
      </div>
      {progress && !graded && (
        <p className="muted concept-history">
          Previous attempts: {progress.attempts} · Best score: {progress.bestScore}/2
          {progress.completedAt ? " · Completed" : ""}
        </p>
      )}
    </section>
  );
}

export function ConceptLibraryPanel({ data, onChange, onToast, onFocus, initialFocus }: Props) {
  const [section, setSection] = useState<"all" | "rw" | "math">("all");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string>(CONCEPT_LESSONS[0].id);
  useEffect(()=>{
    if(!initialFocus)return;
    const lesson=CONCEPT_LESSONS.find(item=>item.id===initialFocus.lessonId);
    if(!lesson)return;
    setSection(lesson.section);
    setCategory(lesson.category);
    setQuery("");
    setSelectedId(lesson.id);
  },[initialFocus?.lessonId,initialFocus?.version]);
  const progress = data.conceptProgress ?? [];
  const completed = new Set(progress.filter((record) => record.completedAt).map((record) => record.lessonId));
  const categories = useMemo(() =>
    [...new Set(CONCEPT_LESSONS.filter((lesson) => section === "all" || lesson.section === section).map((lesson) => lesson.category))],
    [section],
  );
  const filtered = useMemo(() => CONCEPT_LESSONS.filter((lesson) =>
    (section === "all" || lesson.section === section) &&
    (category === "all" || lesson.category === category) &&
    (query.trim() === "" || [lesson.title, lesson.summary, lesson.category, lesson.rule].some(
      (part) => part.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    )),
  ), [section, category, query]);
  const active = filtered.find((lesson) => lesson.id === selectedId) ?? filtered[0] ?? null;
  const activeProgress = progress.find((record) => record.lessonId === active?.id);
  const totalGrammar = CONCEPT_LESSONS.filter((lesson) => lesson.section === "rw").length;
  const totalMath = CONCEPT_LESSONS.length - totalGrammar;

  function recordResult(lesson: ConceptLesson, score: number) {
    onChange((previous) => ({
      ...previous,
      conceptProgress: updateConceptProgress(previous.conceptProgress ?? [], lesson.id, score),
    }));
    onToast(score === 2
      ? "Lesson completed. Cloud sync pending."
      : "Result recorded. Cloud sync pending. Review the explanations and retry.");
  }

  return (
    <div className="concept-library">
      <SectionHeading
        title="SAT Concept Library"
        description="Study Reading & Writing and Math concepts in short lessons, check your understanding, and apply each skill to practice questions."
        action={<span className="tag lime">{completed.size}/{CONCEPT_LESSONS.length} COMPLETED</span>}
      />
      <div className="concept-summary-grid" aria-label="Lesson progress">
        <div className="card">
          <strong>{CONCEPT_LESSONS.length}</strong>
          <span>Guided lessons</span>
        </div>
        <div className="card">
          <strong>{totalGrammar} + {totalMath}</strong>
          <span>Reading & Writing / Math</span>
        </div>
        <div className="card">
          <strong>{completed.size}</strong>
          <span>Completed checks</span>
        </div>
      </div>
      <section className="card concept-filter-card" aria-label="Find a lesson">
        <div className="concept-section-switch">
          {([
            ["all", "All lessons"],
            ["rw", "Reading & Writing"],
            ["math", "Math"],
          ] as const).map(([value, label]) => (
            <button key={value} type="button"
              className={`btn small ${section === value ? "primary" : "ghost"}`}
              aria-pressed={section === value}
              onClick={() => {setSection(value); setCategory("all");}}>
              {label}
            </button>
          ))}
        </div>
        <div className="concept-filter-fields">
          <label className="field">
            <span>Search lessons</span>
            <div className="concept-search-field">
              <Search size={16} aria-hidden="true" />
              <input type="search" placeholder="Slope, commas, transitions..."
                value={query} onChange={(event) => setQuery(event.target.value)} />
            </div>
          </label>
          <label className="field">
            <span>Skill category</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">All skill categories</option>
              {categories.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>
      </section>

      <div className="concept-body">
        <nav className="card concept-list" aria-label="Lesson list">
          <div className="concept-list-head"><strong>Lessons</strong><span className="muted">{filtered.length} results</span></div>
          {filtered.length ? filtered.map((lesson) => (
            <button
              type="button" key={lesson.id}
              className={`concept-list-item ${active?.id === lesson.id ? "active" : ""}`}
              aria-current={active?.id === lesson.id ? "page" : undefined}
              onClick={() => setSelectedId(lesson.id)}
            >
              <span className="concept-list-icon">
                {completed.has(lesson.id) ? <CheckCircle2 size={17} /> : <BookOpenCheck size={17} />}
              </span>
              <span className="concept-list-text">
                <strong>{lesson.title}</strong>
                <small>{lesson.category}</small>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          )) : <p className="muted">No lessons match your search. Try another word or skill.</p>}
        </nav>

        <div className="concept-detail">
          {active ? (
            <article className="card" key={active.id}>
              <div className="concept-detail-head">
                <div>
                  <span className="tag">{active.section === "rw" ? "READING & WRITING" : "MATH"}</span>
                  <h2>{active.title}</h2>
                  <p className="muted">{active.summary}</p>
                </div>
                {completed.has(active.id) && <span className="tag lime">COMPLETED</span>}
              </div>
              <section className="concept-rule">
                <h3>Core rule</h3>
                <p>{active.rule}</p>
              </section>
              <section className="concept-example">
                <strong>Worked example</strong>
                <p>{active.example}</p>
              </section>
              <section className="concept-tips">
                <h3>What to remember</h3>
                <ul>{active.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul>
              </section>
              <LessonCheck
                key={active.id}
                lesson={active}
                progress={activeProgress}
                onResult={(score) => recordResult(active, score)}
              />
              <div className="concept-deeper-practice">
                <div>
                  <strong>Want more practice?</strong>
                  <p className="muted">Start a drill using this lesson’s skill.</p>
                </div>
                <button type="button" className="btn primary" onClick={() => onFocus(active.category, 5, false, {
                  section: active.section, difficulty: "all", skill: conceptLessonSkill(active),
                })}>
                  <Target size={16} /> Practice this skill
                </button>
              </div>
            </article>
          ) : (
            <section className="card"><h3>No matching lessons</h3><p className="muted">Change your search or category filter.</p></section>
          )}
        </div>
      </div>
      <p className="muted concept-footnote">
        These are SAT Studio study lessons, not official College Board material. Completion means answering two formative checks correctly, not a calibrated SAT mastery score.
      </p>
    </div>
  );
}
