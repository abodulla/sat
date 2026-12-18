"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { ScoreImport } from "./onboarding/ScoreImport";
import { localDateKey } from "@/lib/domain/study";
import { REPORTED_SAT_SOURCES, isReportedSatSource, type ReportedSatSource } from "@/lib/domain/reported-sat-baseline";

export type BaselineDraft = { date: string; rw: string; math: string; source: ReportedSatSource };

export function ReportedBaselineFields({ enabled, onEnabled, value, onChange, disabled }: {
  enabled: boolean;
  onEnabled: (enabled: boolean) => void;
  value: BaselineDraft;
  onChange: (value: BaselineDraft) => void;
  disabled?: boolean;
}) {
  const { t: ui } = useInterfaceLanguage();
  return (
    <fieldset className="platinum-auth-preferences">
      <legend>{ui("Your starting point")}</legend>
      <label className="platinum-auth-review">
        <input type="checkbox" checked={enabled} disabled={disabled}
          onChange={event => onEnabled(event.target.checked)} />
        <span>{ui("I have a previous SAT or practice score")}</span>
      </label>
      {enabled ? <>
        <p className="hybrid-auth-step-copy">{ui("Enter the actual section scores from your result. We will save them as self-reported, not verified scores.")}</p>
        <ScoreImport disabled={disabled} onUse={score=>onChange({...score,rw:String(score.rw),math:String(score.math)})}/>
        <div className="field">
          <label htmlFor="signup-baseline-source">{ui("Previous test source")}</label>
          <select id="signup-baseline-source" value={value.source} disabled={disabled}
            onChange={event => { if (isReportedSatSource(event.target.value)) onChange({ ...value, source: event.target.value }); }}>
            {REPORTED_SAT_SOURCES.map(source => <option key={source}>{source}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="signup-baseline-date">{ui("Previous test date")}</label>
          <input id="signup-baseline-date" type="date" min="2000-01-01" max={localDateKey()} required disabled={disabled}
            value={value.date} onChange={event => onChange({ ...value, date: event.target.value })}/>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="signup-baseline-rw">{ui("Previous Reading & Writing score")}</label>
            <input id="signup-baseline-rw" type="number" inputMode="numeric" min={200} max={800} step={10}
              required disabled={disabled} value={value.rw} placeholder="200–800"
              onChange={event => onChange({ ...value, rw: event.target.value })}/>
          </div>
          <div className="field">
            <label htmlFor="signup-baseline-math">{ui("Previous Math score")}</label>
            <input id="signup-baseline-math" type="number" inputMode="numeric" min={200} max={800} step={10}
              required disabled={disabled} value={value.math} placeholder="200–800"
              onChange={event => onChange({ ...value, math: event.target.value })}/>
          </div>
        </div>
      </> : <p className="hybrid-auth-step-copy">{ui("No score yet? You can take the SAT diagnostic after signing in, or start with a study plan.")}</p>}
    </fieldset>
  );
}
