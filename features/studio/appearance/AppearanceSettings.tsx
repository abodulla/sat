"use client";

import { useEffect, useState } from "react";
import {
  appearanceOptions,
  defaultWorkspaceAppearance,
} from "@/lib/domain/workspace-appearance";
import type { WorkspaceTheme } from "@/features/dashboard/workspaceTheme";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import { appearancePresentation } from "./presentation";
import type { useStudentAppearance } from "./useStudentAppearance";

const controls = {
  accent: [
    "Accent theme",
    ["Workspace default", "Indigo", "Forest", "Rose", "Custom"],
  ],
  motion: ["Animation intensity", ["Workspace default", "Subtle", "Off"]],
  speed: ["Animation speed", ["Workspace default", "Quick", "Slow"]],
  cards: ["Card corners", ["Workspace default", "Square", "Rounded"]],
  buttons: ["Button shape", ["Workspace default", "Square", "Rounded", "Pill"]],
  shadows: ["Card shadows", ["Workspace default", "Off", "Soft", "Raised"]],
  effects: ["Visual effects", ["Workspace default", "Plain surfaces"]],
  dashboard: [
    "Dashboard layout",
    ["Workspace default", "Study first", "Progress first"],
  ],
  sidebar: [
    "Sidebar layout",
    ["Workspace default", "Compact", "Start collapsed"],
  ],
  chartPalette: [
    "Chart colors",
    ["Workspace default", "High contrast", "Monochrome"],
  ],
  chartStyle: ["Score chart", ["Lines and points", "Points only"]],
} as const;

type Props = {
  settings: ReturnType<typeof useStudentAppearance>;
  theme: WorkspaceTheme;
  experience: WorkspaceExperience;
};

export function AppearanceSettings({ settings, theme, experience }: Props) {
  const [draft, setDraft] = useState(settings.appearance);
  const [notice, setNotice] = useState("");
  const [motionPreview, replayMotion] = useState(0);
  useEffect(() => {
    setDraft(settings.appearance);
  }, [settings.appearance]);

  const changed = JSON.stringify(draft) !== JSON.stringify(settings.appearance);
  const presentation = appearancePresentation(draft, theme);
  const { error, conflict, snapshot, busy } = settings;

  return (
    <section
      className="card student-profile-card appearance-settings"
      aria-labelledby="appearance-heading"
    >
      <h3 id="appearance-heading">Workspace appearance</h3>
      <p className="muted">
        Save one set of preferences for both workspace designs.
      </p>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {(!snapshot || conflict) &&
        (busy ? (
          <p role="status">Loading saved appearance…</p>
        ) : (
          <button
            className="btn secondary"
            type="button"
            onClick={() => void settings.load()}
          >
            Load saved appearance
          </button>
        ))}
      {snapshot && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            setNotice("");
            if (await settings.save(draft))
              setNotice("Appearance saved to your account.");
          }}
        >
          <fieldset disabled={busy || conflict}>
            <legend className="appearance-settings__legend">
              Customize your workspace
            </legend>
            {Object.keys(controls).some(
              (key) => !settings.allowed(key as keyof typeof controls),
            ) && (
              <p className="notice">
                Some settings are unavailable on your current plan. Your saved
                choices are preserved.
              </p>
            )}
            <div className="appearance-settings__controls">
              {(Object.keys(controls) as (keyof typeof controls)[]).map(
                (key) => {
                  const [label, labels] = controls[key];
                  return (
                    <label key={key}>
                      {label}
                      <select
                        disabled={!settings.allowed(key)}
                        value={draft[key]}
                        onChange={(event) => {
                          setNotice("");
                          const value = event.target.value;
                          setDraft((current) => ({ ...current, [key]: value }));
                        }}
                      >
                        {appearanceOptions[key].map((option, index) => (
                          <option key={option} value={option}>
                            {labels[index]}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                },
              )}
              {draft.accent === "custom" && (
                <label>
                  Custom accent color
                  <input
                    type="color"
                    value={draft.customColor}
                    onChange={(event) => {
                      setNotice("");
                      setDraft({ ...draft, customColor: event.target.value });
                    }}
                  />
                </label>
              )}
              <label>
                Corner radius
                <select
                  disabled={!settings.allowed("radius")}
                  value={draft.radius ?? ""}
                  onChange={(event) => {
                    setNotice("");
                    setDraft({
                      ...draft,
                      radius:
                        event.target.value === ""
                          ? null
                          : Number(event.target.value),
                    });
                  }}
                >
                  <option value="">Workspace default</option>
                  {[0, 4, 8, 12, 16, 20, 24, 28, 32].map((radius) => (
                    <option key={radius} value={radius}>
                      {radius} px
                    </option>
                  ))}
                  {draft.radius !== null && draft.radius % 4 !== 0 && (
                    <option value={draft.radius}>{draft.radius} px</option>
                  )}
                </select>
              </label>
            </div>
            <div
              {...presentation}
              className="appearance-preview"
              data-preview-experience={experience}
              data-preview-theme={theme}
              data-preview-dashboard={draft.dashboard}
            >
              <h4>Live preview</h4>
              <div
                key={motionPreview}
                className={
                  "appearance-preview__layout" +
                  (motionPreview ? " appearance-preview__sample" : "")
                }
              >
                <div className="appearance-preview__sidebar">Overview</div>
                <div className="appearance-preview__card">
                  <strong>Study plan</strong>
                  <span className="appearance-preview__button">
                    Open planner
                  </span>
                </div>
                <div className="appearance-preview__card appearance-preview__chart">
                  <strong>Score chart style</strong>
                  <div
                    className="appearance-preview__series"
                    aria-hidden="true"
                  >
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn ghost small"
                disabled={draft.motion === "off"}
                onClick={() => replayMotion((value) => value + 1)}
              >
                Preview animation
              </button>
            </div>
            <div className="appearance-settings__actions">
              <button type="submit" className="btn primary" disabled={!changed}>
                Save appearance
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => {
                  setNotice(
                    "Defaults are ready to preview. Save appearance to apply them.",
                  );
                  setDraft(defaultWorkspaceAppearance);
                }}
              >
                Reset to defaults
              </button>
            </div>
          </fieldset>
          {notice && (
            <p role="status" className="muted">
              {notice}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
