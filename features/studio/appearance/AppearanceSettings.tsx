"use client";

import { useEffect, useState } from "react";
import { LayoutDashboard, LockKeyhole, Palette, Shapes, Moon, Sun, Monitor } from "lucide-react";
import {
  appearanceOptions,
  defaultWorkspaceAppearance,
} from "@/lib/domain/workspace-appearance";
import type { WorkspaceTheme, WorkspaceThemePreference } from "@/features/dashboard/workspaceTheme";
import { dynamicWorkspaceEnabled, type WorkspaceExperience } from "@/lib/domain/workspace-experience";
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
  effects: ["Visual effects", ["Workspace default", "Plain surfaces", "Background circles"]],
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

const groups = [
  {
    title: "Colors & charts",
    icon: Palette,
    fields: ["accent", "chartPalette", "chartStyle", "effects"],
  },
  {
    title: "Cards & buttons",
    icon: Shapes,
    fields: ["cards", "buttons", "radius", "shadows"],
  },
  {
    title: "Layout & motion",
    icon: LayoutDashboard,
    fields: ["dashboard", "sidebar", "motion", "speed"],
  },
] as const;

type Props = {
  settings: ReturnType<typeof useStudentAppearance>;
  theme: WorkspaceTheme;
  preference: WorkspaceThemePreference;
  onTheme: (next: WorkspaceThemePreference) => void;

  experience: WorkspaceExperience;
};

export function AppearanceSettings({ settings, theme, experience, preference, onTheme }: Props) {
  const [draft, setDraft] = useState(settings.appearance);
  const [base, setBase] = useState(settings.appearance);
  const [notice, setNotice] = useState("");
  const [motionPreview, replayMotion] = useState(0);
  useEffect(() => {
    if (JSON.stringify(draft)===JSON.stringify(base) || JSON.stringify(draft)===JSON.stringify(settings.appearance)) {
      setDraft(settings.appearance);
      setBase(settings.appearance);
    }
  }, [settings.appearance,base,draft]);
  const newer = JSON.stringify(base)!==JSON.stringify(settings.appearance);

  const changed = JSON.stringify(draft) !== JSON.stringify(settings.appearance);
  const presentation = appearancePresentation(draft, theme);
  const { error, conflict, snapshot, busy } = settings;

  return (
    <section
      className="card student-profile-card appearance-settings"
      aria-labelledby="appearance-heading"
    >
      <h3 id="appearance-heading" tabIndex={-1}>Workspace appearance</h3>
      <fieldset className="appearance-theme">
        <legend>Account theme</legend>
        <div>
          {([["light", "Light", Sun], ["dark", "Dark", Moon], ["system", "System", Monitor]] as const)
            .map(([id, label, Icon]) => (
              <label key={id}>
                <input type="radio" name="device-theme" checked={id === preference}
                  onChange={() => onTheme(id)} value={id} />
                <Icon size={18} aria-hidden />{label}
              </label>
            ))}
        </div>
        <small className="muted" role="status">
          {preference === "system" ? `Following your device in ${theme} mode.`
            : "Syncs across devices. System follows the current device."}
        </small>
      </fieldset>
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
          {newer && <div role="alert">
            Your saved appearance changed. Review the choices before saving.
            <button type="button" className="btn secondary" onClick={()=>{setBase(settings.appearance);setDraft(settings.appearance)}}>Use saved appearance</button>
            <button type="button" className="btn secondary" onClick={()=>setBase(settings.appearance)}>Keep appearance draft</button>
          </div>}
          <fieldset disabled={busy || conflict || newer}>
            <legend className="appearance-settings__legend">
              {dynamicWorkspaceEnabled ? "Account preferences for both workspaces" : "Account preferences"}
            </legend>
            {groups.some((group) =>
              group.fields.some((key) => !settings.allowed(key)),
            ) && (
              <p className="notice" id="appearance-limits">
                Some settings are unavailable on your current plan. Your saved choices are preserved.
              </p>
            )}
            <div className="appearance-settings__controls">
              {groups.map(({ title, icon: Icon, fields }) => (
                <div
                  key={title}
                  className="appearance-settings__group"
                  role="group"
                  aria-label={title}
                >
                  <h4>
                    <Icon size={18} aria-hidden />
                    {title}
                  </h4>
                  {fields.map((key) => {
                    const available = settings.allowed(key);
                    const lock = !available && (
                      <LockKeyhole size={14} aria-hidden />
                    );
                    if (key === "radius")
                      return (
                        <label key={key}>
                          <span>Corner radius {lock}</span>
                          <select
                            disabled={!available} aria-describedby={!available ? "appearance-limits" : undefined}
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
                            {draft.radius !== null &&
                              draft.radius % 4 !== 0 && (
                                <option value={draft.radius}>
                                  {draft.radius} px
                                </option>
                              )}
                          </select>
                        </label>
                      );
                    const [label, labels] = controls[key];
                    return (
                      <label key={key}>
                        <span>
                          {label} {lock}
                        </span>
                        <select
                          disabled={!available} aria-describedby={!available ? "appearance-limits" : undefined}
                          value={draft[key]}
                          onChange={(event) => {
                            setNotice("");
                            const value = event.target.value;
                            setDraft((current) => ({
                              ...current,
                              [key]: value,
                            }));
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
                  })}
                  {fields.some((key) => key === "accent") &&
                    draft.accent === "custom" && (
                      <label>
                        Custom accent color
                        <input
                          type="color"
                          disabled={!settings.allowed("customColor")} aria-describedby={!settings.allowed("customColor") ? "appearance-limits" : undefined}
                          value={draft.customColor}
                          onChange={(event) => {
                            setNotice("");
                            setDraft({
                              ...draft,
                              customColor: event.target.value,
                            });
                          }}
                        />
                      </label>
                    )}
                </div>
              ))}
            </div>
            <div
              {...presentation}
              className="appearance-preview"
              data-preview-experience={experience}
              data-preview-theme={theme}
              data-preview-dashboard={draft.dashboard}
            >
              <h4>Live preview</h4>
              <p className="muted">Example layout and chart. Save to apply these choices.</p>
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
                  <svg
                    className="appearance-preview__series"
                    viewBox="0 0 160 44"
                    aria-hidden
                  >
                    {["total", "rw", "math"].map((series, i) => {
                      const points = [
                        [4, 30],
                        [46, 16],
                        [83, 23],
                        [118, 12],
                        [156, 4],
                      ];
                      return (
                        <g key={series} transform={`translate(0 ${i * 5})`}>
                          {draft.chartStyle !== "points" && (
                            <polyline
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              points={points
                                .map(([x, y]) => x + "," + y)
                                .join(" ")}
                            />
                          )}
                          {points.map(([x, y]) => (
                            <circle
                              key={x}
                              cx={x}
                              cy={y}
                              r="2.4"
                              fill="currentColor"
                            />
                          ))}
                        </g>
                      );
                    })}
                  </svg>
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
