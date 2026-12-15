"use client";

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
  return (
    <fieldset className="platinum-auth-preferences">
      <legend>Your starting point</legend>
      <label className="platinum-auth-review">
        <input type="checkbox" checked={enabled} disabled={disabled}
          onChange={event => onEnabled(event.target.checked)} />
        <span>I have a previous SAT or practice score</span>
      </label>
      {enabled ? <>
        <p className="hybrid-auth-step-copy">Enter the actual section scores from your result. We will save them as self-reported, not verified scores.</p>
        <label className="field" htmlFor="signup-baseline-source">
          <span>Previous test source</span>
          <select id="signup-baseline-source" value={value.source} disabled={disabled}
            onChange={event => { if (isReportedSatSource(event.target.value)) onChange({ ...value, source: event.target.value }); }}>
            {REPORTED_SAT_SOURCES.map(source => <option key={source}>{source}</option>)}
          </select>
        </label>
        <label className="field" htmlFor="signup-baseline-date">
          <span>Previous test date</span>
          <input id="signup-baseline-date" type="date" min="2000-01-01" max={localDateKey()} required disabled={disabled}
            value={value.date} onChange={event => onChange({ ...value, date: event.target.value })}/>
        </label>
        <div className="form-grid">
          <label className="field" htmlFor="signup-baseline-rw">
            <span>Previous Reading &amp; Writing score</span>
            <input id="signup-baseline-rw" type="number" inputMode="numeric" min={200} max={800} step={10}
              required disabled={disabled} value={value.rw} placeholder="200–800"
              onChange={event => onChange({ ...value, rw: event.target.value })}/>
          </label>
          <label className="field" htmlFor="signup-baseline-math">
            <span>Previous Math score</span>
            <input id="signup-baseline-math" type="number" inputMode="numeric" min={200} max={800} step={10}
              required disabled={disabled} value={value.math} placeholder="200–800"
              onChange={event => onChange({ ...value, math: event.target.value })}/>
          </label>
        </div>
      </> : <p className="hybrid-auth-step-copy">No score yet? You can take the SAT diagnostic after signing in, or start with a study plan.</p>}
    </fieldset>
  );
}
