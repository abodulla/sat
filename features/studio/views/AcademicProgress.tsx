"use client";
import { useState } from "react";
import type { academicProgress } from "@/lib/domain/academic-progress";
import { percent, type Counts } from "@/lib/domain/student-analytics";
import type { StudioViewProps } from "../useStudioController";

type Progress = ReturnType<typeof academicProgress>;
const ratio = (row: Counts) =>
  row.total ? `${row.correct}/${row.total} · ${percent(row)}%` : "No evidence";
const dateLabel = (time: number) =>
  new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const sectionLabel = (section: string) =>
  section === "math" ? "Math" : "Reading & Writing";

export function WeeklyRecap({
  progress,
  focusPractice,
  navigate,
  workspaceExperience,
}: {
  progress: Progress;
} & Pick<
  StudioViewProps,
  "focusPractice" | "navigate" | "workspaceExperience"
>) {
  const { current, previous, matches, focus } = progress;
  const [compare, setCompare] = useState(false);
  return (
    <section
      className="card analytics-card evidence-panel"
      aria-label="Weekly practice recap"
    >
      <div className="evidence-heading">
        <h3>Weekly practice recap</h3>
        <button
          type="button"
          className="btn secondary small"
          aria-expanded={compare}
          onClick={() => setCompare(!compare)}
        >
          {compare ? "Hide comparison" : "Compare skills"}
        </button>
      </div>
      <p className="analytics-note">
        Monday through{" "}
        {new Date(current.to).toLocaleString("en-US", {
          weekday: "long",
          hour: "numeric",
          minute: "2-digit",
          timeZone: "UTC",
        })}{" "}
        UTC · personal practice only, independent of activity filters.
      </p>
      <div className="evidence-grid">
        {[current, previous].map((week, i) => (
          <article key={week.from}>
            <h4>
              {i ? "Previous week" : "This week"} · {dateLabel(week.from)} –{" "}
              {dateLabel(week.to)}
            </h4>
            <strong>{ratio(week.accuracy)}</strong>
            {week.sessions ? (
              <>
                <p>
                  {week.attempts} answered of {week.accuracy.total} graded ·{" "}
                  {week.accuracy.total - week.attempts} skipped
                </p>
                <p>
                  {week.sessions} completed{" "}
                  {week.sessions === 1 ? "set" : "sets"} · {week.days} active{" "}
                  {week.days === 1 ? "day" : "days"}
                </p>
                {week.missing > 0 && (
                  <p>Excluded due to missing answer details · {week.missing}</p>
                )}
              </>
            ) : (
              <p>No completed practice in this period.</p>
            )}
            {week.mastery && (
              <p>
                Mastery at period end ·{" "}
                {week.mastery.total
                  ? week.mastery.verified +
                    " of " +
                    week.mastery.total +
                    " recovery checks verified, " +
                    week.mastery.building +
                    " in progress"
                  : "No recovery checks yet"}
              </p>
            )}
          </article>
        ))}
      </div>
      {compare && (
        <div>
          <p>
            Only skills with at least two fresh independent practice answers in
            each period are compared. Different questions can vary in
            difficulty.
          </p>
          {matches.length ? (
            matches.map((item) => (
              <div className="evidence-heading" key={item.label}>
                <strong>{item.label}</strong>
                <span>
                  {ratio(item.previous)} → {ratio(item.current)} (
                  {item.change > 0 ? "+" : ""}
                  {item.change} percentage points)
                </span>
              </div>
            ))
          ) : (
            <p>More matching answers are needed to compare skills.</p>
          )}
        </div>
      )}
      <div className="evidence-action">
        <div>
          <strong>Next step</strong>
          <p>
            {focus
              ? `${focus.label} had the lowest accuracy this week among skills with two or more fresh independent answers (${ratio(focus)}).`
              : current.sessions
                ? "Try mixed practice to add more evidence across skills."
                : "Start with a short set to see how you’re doing this week."}
          </p>
        </div>
        <button
          className="btn primary small"
          type="button"
          onClick={() =>
            focus
              ? focusPractice(focus.category, 5, false, {
                  section: focus.section,
                  skill: focus.skill,
                  difficulty: "all",
                })
              : focusPractice("all", 5)
          }
        >
          Set up practice
        </button>
      </div>
      {workspaceExperience === "ai" && (
        <details>
          <summary>How Studio interprets this evidence</summary>
          <p>
            {current.accuracy.total
              ? `The recap uses ${current.accuracy.total} graded practice questions, including skips. Your recommendation uses first encounters without hints, guesses or review flags. Repeating a solution can help you learn, but does not verify mastery.`
              : "A quiet week provides no evidence about a change in skill. Work through questions before comparing results."}
          </p>
          <p>
            These calculations work offline from the AI provider. For a guided
            explanation, choose “Explain my weekly recap” in the Study Agent.
          </p>
          <button
            className="btn secondary small"
            type="button"
            onClick={() => navigate("agent")}
          >
            Open Study Agent
          </button>
        </details>
      )}
    </section>
  );
}

export function PracticeEvidence({
  progress,
  practice,
}: {
  progress: Progress;
  practice: boolean;
}) {
  const { groups, guessed, estimates, highMisses, lowSuccesses, skills } =
    progress;
  return (
    <section
      className="card analytics-card evidence-panel"
      aria-label="Skill and confidence evidence"
    >
      <h3>Skill evidence</h3>
      <p>
        Activity filters apply here. Question accuracy includes skipped and
        repeated questions. Fresh results use first encounters without help,
        guesses, review flags or diagnostics. Classroom grades and mastery
        checks are separate.
      </p>
      {skills.length ? (
        <details>
          <summary>
            View {skills.length} tested{" "}
            {skills.length === 1 ? "skill" : "skills"}
          </summary>
          <div className="evidence-grid">
            {skills.map((item) => (
              <article key={item.skill}>
                <h4>{item.label}</h4>
                <small>
                  {sectionLabel(item.section)} · {item.category}
                </small>
                <p>All graded · {ratio(item)}</p>
                <p>Fresh · {ratio(item.fresh)}</p>
                {item.fresh.total >= 3 &&
                  item.fresh.correct === item.fresh.total && (
                    <strong>Consistently correct so far</strong>
                  )}
                {item.fresh.total >= 2 &&
                  item.fresh.correct < item.fresh.total && (
                    <strong>Review missed questions</strong>
                  )}
              </article>
            ))}
          </div>
        </details>
      ) : (
        <p>No skill-tagged answers in this selection.</p>
      )}
      {practice && (
        <>
          <h3>Practice estimate</h3>
          <p>
            Estimated accuracy on similar questions, based on at least eight
            fresh answers per section. The 95% Wilson range reflects sample
            size. Question choice and difficulty also matter. This is not a
            scaled SAT score.
          </p>
          <div className="evidence-grid">
            {estimates.map(({ section, interval, ...counts }) => (
              <article key={section}>
                <h4>{sectionLabel(section)}</h4>
                <strong>
                  {interval
                    ? `${interval.low}–${interval.high}%`
                    : `${8 - counts.total} more needed`}
                </strong>
                <p>Observed · {ratio(counts)}</p>
              </article>
            ))}
          </div>
          <h3>Confidence before feedback</h3>
          <p>
            Answered practice questions only. A guess can appear at any level.
          </p>
          <div className="evidence-grid">
            {(["high", "medium", "low", "unknown"] as const).map((level) => (
              <article key={level}>
                <h4>{level[0].toUpperCase() + level.slice(1)}</h4>
                <strong>{ratio(groups[level])}</strong>
              </article>
            ))}
          </div>
          <p>Guesses · {ratio(guessed)}</p>
          {highMisses.length > 0 && (
            <p>
              Recheck your reasoning on{" "}
              {groups.high.total - groups.high.correct} high-confidence misses ·{" "}
              {highMisses.join(", ")}
            </p>
          )}
          {lowSuccesses.length > 0 && (
            <p>
              Explain how you solved {groups.low.correct} low-confidence correct
              answers · {lowSuccesses.join(", ")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
