"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useMemo } from "react";
import type { Data } from "@/lib/core";
import { analyzeSkillMastery } from "@/lib/domain/mastery";

export function MasteryPanel({ data, onFocus }: { data: Data; onFocus: (category: string) => void }) {
  const { t: ui } = useInterfaceLanguage();
  const skills = useMemo(() => analyzeSkillMastery([
    ...data.practices.flatMap(p => p.review ?? []),
    ...(data.mockExams ?? []).flatMap(exam => exam.modules.flatMap(module => module.review))
  ]), [data.practices, data.mockExams]);
  return (
    <section className="card" aria-label={ui("Skill mastery")}>
      <h3>{ui("Skill mastery & next steps")}</h3>
      <p className="muted">{ui("Based on your answered practice questions, not an official SAT score prediction. At least eight answers with 85% accuracy are required for proficiency.")}</p>
      {!skills.length ? <p>{ui("Complete a practice session to see your skill priorities.")}</p> :
        <div className="academy-stack">
          {skills.map(skill => <div key={skill.section + skill.category} className="academy-question">
            <div className="academy-row">
              <strong>{skill.category}</strong>
              <span className="tag">{skill.mastery.replace("-", " ")}</span>
            </div>
            <p>{skill.accuracy}{ui("% correct (")}{skill.correct}/{skill.attempted}) · {skill.section === "rw" ? ui("Reading & Writing") : ui("Math")}</p>
            <progress max={100} value={skill.accuracy} aria-label={skill.category + " accuracy"} style={{width:"100%"}} />
            <p className="muted">{skill.nextAction}</p>
            <button className="btn secondary small" onClick={() => onFocus(skill.category)}>{ui("Practice this skill")}</button>
          </div>)}
        </div>}
    </section>
  );
}
