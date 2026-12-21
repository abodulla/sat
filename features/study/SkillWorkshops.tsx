"use client";

import type { VideoResume } from "@/lib/domain/concepts";
import { useState } from "react";
import { guides, workshops } from "@/lib/content/workshops";
import { SAT_SKILLS } from "@/lib/domain/sat-skills";
import type { PracticeSetup } from "@/features/studio/model";

export function SkillWorkshops({
  onFocus,
  blocked,
  resume,
  onResume,
}: {
  blocked: ReadonlySet<string>;
  resume?: VideoResume;
  onResume: (state?: VideoResume) => void;
  onFocus: (
    category: string,
    count: number,
    fresh: boolean,
    filters: Pick<PracticeSetup, "section" | "difficulty" | "skill">,
  ) => void;
}) {
  const available = workshops.filter((w) => !blocked.has("video:" + w.skill));
  const [selected, setSelected] = useState(() => resume?.skill);
  const item = available.find((w) => w.skill === selected) ?? available[0];
  const [failed, setFailed] = useState("");
  if (!item) return <p role="status">No videos are currently available.</p>;
  const seconds = resume?.skill === item.skill ? resume.seconds : 0;
  function record(video: HTMLVideoElement, force = false) {
    const position = Math.floor(video.currentTime);
    if (
      !video.ended &&
      Number.isFinite(position) &&
      (force || Math.abs(position - seconds) >= 10) &&
      (position !== seconds || resume?.skill !== item.skill)
    )
      onResume({ skill: item.skill, seconds: position });
  }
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
      <summary>Video lessons, practice challenges and study guides</summary>
      <div style={{ display: "grid", gap: 16, minWidth: 0, marginTop: 16 }}>
        <label className="field">
          Choose a skill
          <select
            style={{ maxWidth: "100%" }}
            value={available.indexOf(item)}
            onChange={(e) => {
              const next = available[Number(e.target.value)].skill;
              setSelected(next);
              setFailed("");
            }}
          >
            {available.map((w, i) => (
              <option value={i} key={w.skill}>
                {w.title}
              </option>
            ))}
          </select>
        </label>
        {seconds > 0 && (
          <small>
            Playback saved at {Math.floor(seconds / 60)}:
            {String(seconds % 60).padStart(2, "0")}. Play to continue.
          </small>
        )}
        <video
          key={item.skill}
          controls
          onLoadedMetadata={({ currentTarget: clip }) => {
            if (seconds > 0 && seconds < clip.duration)
              clip.currentTime = seconds;
          }}
          onPause={(event) => record(event.currentTarget, true)}
          onTimeUpdate={(event) => record(event.currentTarget)}
          onEnded={() => onResume(undefined)}
          onError={() => setFailed(item.skill)}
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
        {failed === item.skill && (
          <p role="alert">
            Video unavailable. Read the complete transcript below.
          </p>
        )}
        <details>
          <summary>Read the full transcript · silent video</summary>
          {item.cards.map(([title, body]) => (
            <p key={title}>
              <strong>{title}</strong>
              <br />
              {body}
            </p>
          ))}
        </details>
        <section aria-label="Practice challenge">
          <h3>{target.label} challenge</h3>
          <p>
            Try up to five fresh questions without hints. Mark guesses, then
            check your reasoning in the review.
          </p>
          <button
            className="btn secondary"
            type="button"
            onClick={() =>
              onFocus(target.domain, 5, true, {
                section: target.section,
                skill: item.skill,
                difficulty: "all",
              })
            }
          >
            Set up this challenge
          </button>
        </section>
        <h3>Study guides</h3>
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
