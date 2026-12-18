"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useState } from "react";
import { guides, workshops } from "@/lib/content/workshops";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import type { PracticeSetup } from "@/features/studio/model";

export function SkillWorkshops({
  onFocus,
}: {
  onFocus: (
    category: string,
    count: number,
    fresh: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [selected, setSelected] = useState(0);
  const item = workshops[selected];
  const target = SAT_SKILLS.find((s) => s.id === item.skill)!;
  return (
    <details
      className="card"
      data-workshops
      onToggle={(e) => {
        if (!e.currentTarget.open)
          e.currentTarget.querySelector("video")?.pause();
      }}
    >
      <summary>{ui("Video lessons, practice challenges and study guides")}</summary>
      <div style={{ display: "grid", gap: 16, minWidth: 0, marginTop: 16 }}>
        <label className="field">
          {ui("Choose a skill")}
          <select
            style={{ maxWidth: "100%" }}
            value={selected}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {workshops.map((w, i) => (
              <option value={i} key={w.skill}>
                {w.title}
              </option>
            ))}
          </select>
        </label>
        <video
          key={item.skill}
          controls
          playsInline
          preload="none"
          aria-label={item.title}
          style={{
            width: "100%",
            maxWidth: 800,
            aspectRatio: "16/9",
            borderRadius: 12,
            background: "#091831",
          }}
          src={"/lessons/" + item.skill + ".webm"}
        />
        <details>
          <summary>{ui("Read the full lesson · silent video")}</summary>
          {item.cards.map(([title, body]) => (
            <p key={title}>
              <strong>{title}</strong>
              <br />
              {body}
            </p>
          ))}
        </details>
        <section aria-label={ui("Practice challenge")}>
          <h3>{target.label} {ui("challenge")}</h3>
          <p>
            {ui("Try five questions without hints. Aim for four correct, mark guesses, then check your reasoning in the review.")}
          </p>
          <button
            className="btn secondary"
            type="button"
            onClick={() =>
              onFocus(target.domain, 5, false, {
                section: target.section,
                skill: item.skill,
                difficulty: "all",
              })
            }
          >
            {ui("Set up this challenge")}
          </button>
        </section>
        <h3>{ui("Study guides")}</h3>
        {guides.map((g) => (
          <details key={g.title}>
            <summary>{g.title}</summary>
            <ol>
              {g.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </details>
        ))}
      </div>
    </details>
  );
}
