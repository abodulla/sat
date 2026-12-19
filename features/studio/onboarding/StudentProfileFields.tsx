"use client";
import { Camera, UserRound } from "lucide-react";
import { type ReactNode } from "react";
import {
  schoolGrades,
  countryCodes,
  type SignupProfile,
} from "@/lib/domain/account-setup";

function countryList(lang: string) {
  const regions = new Intl.DisplayNames([lang], { type: "region" });
  return countryCodes
    .map((code) => ({ code, name: regions.of(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}
const countries = countryList("en");

export function StudentProfileFields({
  profile,
  onChange,
  photo,
  onPhoto,
  disabled,
  children,
}: {
  profile: SignupProfile;
  onChange: (p: SignupProfile) => void;
  photo: string;
  onPhoto: (file?: File) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <div className="signup-profile">
      <div>
        <label className="signup-picture">
          {photo ? (
            <img src={photo} alt="" width={100} height={100} />
          ) : (
            <UserRound aria-hidden="true" />
          )}
          <span>
            <Camera size={18} aria-hidden="true" />
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose profile photo"
            disabled={disabled}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) onPhoto(file);
              event.currentTarget.value = "";
            }}
          />
        </label>
        {photo && (
          <button
            className="hybrid-auth-text-link"
            type="button"
            disabled={disabled}
            onClick={() => onPhoto()}
          >
            Remove photo
          </button>
        )}
      </div>
      <div>
        {children}
        <label className="field">Preferred language
          <select disabled={disabled} value={profile.language ?? "en"}
            onChange={e => onChange({...profile, language: e.target.value === "ar" ? "ar" : "en"})}>
            <option value="en">English</option>
            <option value="ar">Arabic</option>
          </select>
          <small>The interface currently uses English.</small>
        </label>
        <div className="field">
          <label htmlFor="signup-grade">
            Grade
          </label>
          <select
            id="signup-grade"
            value={profile.grade ?? ""}
            onChange={(e) =>
              onChange({ ...profile, grade: e.target.value || undefined })
            }
          >
            <option value="">Select your grade</option>
            {schoolGrades.map((grade) => (
              <option key={grade} value={grade}>
                {grade}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="signup-country">Country</label>
          <select
            id="signup-country"
            value={profile.country ?? ""}
            onChange={(e) =>
              onChange({ ...profile, country: e.target.value || undefined })
            }
          >
            <option value="">Select your country</option>
            {countries.map(({ name, code }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
