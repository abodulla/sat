"use client";

import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import { skillLabel } from "@/lib/domain/review-skill";
import { useMemo } from "react";
import type { Data } from "@/lib/domain/types";
import { RW_CATEGORIES, MATH_CATEGORIES } from "@/lib/domain/types";
import { analyzeSkillMastery } from "@/lib/domain/mastery";

export function ReadinessMapPanel({
  data,
  onFocus,
}: {
  data: Data;
  onFocus: (category: string, skill?: string) => void;
}) {
  const skills = useMemo(
    () =>
      analyzeSkillMastery([
        ...data.practices.flatMap((practice) => practice.review ?? []),
        ...(data.mockExams ?? []).flatMap((exam) =>
          exam.modules.flatMap((module) => module.review),
        ),
      ]),
    [data.practices, data.mockExams],
  );
  const catalog = [
    ...RW_CATEGORIES.map((category) => ({ section: "rw", category })),
    ...MATH_CATEGORIES.map((category) => ({ section: "math", category })),
  ] as const;
  const proficient = skills.filter((skill) => skill.skill && skill.mastery === "proficient").length;

  return (
    <section className="card" aria-label="SAT skill readiness map" style={{ marginBottom: 18 }}>
      <div className="card-title">
        <h3>Skill readiness map</h3>
        <span className="tag">{proficient} / {SAT_SKILLS.length} PROFICIENT</span>
      </div>
      <p className="muted">
        Each domain shows the skill that needs the most work based on reviewed
        practice and exam answers. These levels are study guidance.
      </p>
      <div className="academy-stack">
        {catalog.map(({ section, category }) => {
          const skill = skills.find((entry) => entry.skill && entry.section === section && entry.category === category);
          const label = !skill
            ? "Not assessed"
            : skill.mastery === "needs-practice"
              ? "Needs practice"
              : skill.mastery === "developing"
                ? "Developing"
                : "Proficient";
          return (
            <div className="academy-question" key={section + category}>
              <div className="academy-row" style={{ gap: 12, flexWrap: "wrap" }}>
                <div>
                  <strong>{skillLabel(skill?.skill) ?? category}</strong>
                  <small className="muted" style={{ display: "block" }}>
                    {skill ? category : section === "rw" ? "Reading & Writing" : "Math"} ·
                    {skill ? ` ${skill.correct}/${skill.attempted} correct` : " No reviewed answers"}
                  </small>
                </div>
                <span className="tag">{label}</span>
              </div>
              <progress
                max={100}
                value={skill?.accuracy ?? 0}
                style={{ width: "100%", marginTop: 10 }}
                aria-label={`${category} reviewed question accuracy`}
              />
              <div className="academy-row" style={{ gap: 12, flexWrap: "wrap" }}>
                <small className="muted">
                  {skill ? `${skill.accuracy}% correct · ${skill.nextAction}` : "Complete a practice set to assess this skill."}
                </small>
                <button className="btn secondary small" type="button" onClick={() => onFocus(category, skill?.skill)}>
                  Practice skill
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
