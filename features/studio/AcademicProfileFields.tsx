"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  return (
    <>
      <div className="field">
        <label htmlFor={idPrefix + "-graduation-year"}>{ui("Graduation year (optional)")}</label>
        <input
          id={idPrefix + "-graduation-year"}
          type="number"
          inputMode="numeric"
          min={2000}
          max={2100}
          step={1}
          placeholder={ui("e.g. 2028")}
          value={value.graduationYear ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({
            ...value,
            graduationYear: event.target.value === "" ? undefined : Number(event.target.value),
          })}
        />
      </div>
      <div className="field">
        <label htmlFor={idPrefix + "-sat-experience"}>{ui("SAT experience (optional)")}</label>
        <select
          id={idPrefix + "-sat-experience"}
          value={value.satExperience ?? ""}
          disabled={disabled}
          onChange={(event) => onChange({
            ...value,
            satExperience: isSatExperience(event.target.value) ? event.target.value : undefined,
          })}
        >
          <option value="">{ui("Prefer not to say")}</option>
          {SAT_EXPERIENCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
    </>
  );
}
