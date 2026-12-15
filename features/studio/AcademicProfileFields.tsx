"use client";

import {
  isSatExperience,
  SAT_EXPERIENCE_OPTIONS,
  type StudentAcademicProfile,
} from "@/lib/domain/account-profile";

type Props = {
  value: StudentAcademicProfile;
  onChange: (value: StudentAcademicProfile) => void;
  idPrefix: string;
  disabled?: boolean;
};

/** Shared optional academic context. Neither answer is a measured SAT result. */
export function AcademicProfileFields({ value, onChange, idPrefix, disabled }: Props) {
  return (
    <>
      <label className="field" htmlFor={idPrefix + "-graduation-year"}>
        <span>Graduation year (optional)</span>
        <input
          id={idPrefix + "-graduation-year"}
          type="number"
          inputMode="numeric"
          min={2000}
          max={2100}
          step={1}
          placeholder="e.g. 2028"
          value={value.graduationYear ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({
            ...value,
            graduationYear: event.target.value === "" ? undefined : Number(event.target.value),
          })}
        />
      </label>
      <label className="field" htmlFor={idPrefix + "-sat-experience"}>
        <span>SAT experience (optional)</span>
        <select
          id={idPrefix + "-sat-experience"}
          value={value.satExperience ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({
            ...value,
            satExperience: isSatExperience(event.target.value) ? event.target.value : undefined,
          })}
        >
          <option value="">Prefer not to say</option>
          {SAT_EXPERIENCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
    </>
  );
}
