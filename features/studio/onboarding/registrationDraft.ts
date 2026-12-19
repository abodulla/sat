import type { StudentAcademicProfile } from "@/lib/domain/account-profile";
import {
  currentProfile,
  validSignupProfile,
  type SignupProfile,
  type AccountSetup,
} from "@/lib/domain/account-setup";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import type { BaselineDraft } from "../ReportedBaselineFields";

const key = "sat-registration-v1";
const ttl = 30 * 60 * 1000;
let expiry: ReturnType<typeof setTimeout> | undefined;
export type RegistrationDraft = {
  role: AccountSetup["role"];
  step: number;
  profile?: SignupProfile;
  name: string;
  email: string;
  academicProfile: StudentAcademicProfile;
  target: string;
  date: string;
  days: boolean[];
  minutes: number;
  baseline?: BaselineDraft;
  workspace: WorkspaceExperience;
  reading: string;
  math: string;
  method: string;
  explanation: string;
  organization: string;
  specialty: string;
  preference?: string;
  qualification?: string;
  coordinator?: string;
  documentation?: string;
};

export function clearDraft() {
  clearTimeout(expiry);
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* May be disabled. */
  }
}

// Opt-in, pre-account and tab-scoped. Deliberately accept no credentials,
// raw files, mail links, OAuth data or authorization/consent flags.
export function saveDraft(draft: RegistrationDraft) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ expires: Date.now() + ttl, draft }),
    );
    clearTimeout(expiry);
    expiry = setTimeout(clearDraft, ttl);
    return true;
  } catch {
    return false;
  }
}

export function readDraft(): RegistrationDraft | null {
  try {
    const { expires, draft: d } = JSON.parse(
      sessionStorage.getItem(key) ?? "null",
    );
    if (
      Number.isFinite(expires) &&
      expires > Date.now() &&
      expires <= Date.now() + ttl &&
      ["student", "parent", "center", "instructor"].includes(d.role) &&
      Number.isInteger(d.step) &&
      d.step >= 0 &&
      (d.profile === undefined || validSignupProfile(d.profile, d.role)) &&
      d.step <= (d.role === "student" ? 5 : 3) &&
      ["ai", "dynamic"].includes(d.workspace) &&
      Array.isArray(d.days) &&
      d.days.length === 7 &&
      d.days.every((v: unknown) => typeof v === "boolean") &&
      [15, 30, 45, 60, 90, 120, 180].includes(d.minutes) &&
      [
        d.name,
        d.email,
        d.target,
        d.date,
        d.reading,
        d.math,
        d.method,
        d.explanation,
        d.organization,
        d.specialty,
        d.preference ?? "", d.qualification ?? "", d.coordinator ?? "", d.documentation ?? "",
      ].every((v) => typeof v === "string" && v.length <= 180) &&
      d.academicProfile &&
      typeof d.academicProfile === "object" &&
      (!d.baseline ||
        [
          d.baseline.date,
          d.baseline.source,
          d.baseline.rw,
          d.baseline.math,
        ].every((v) => typeof v === "string"))
    ) {
      clearTimeout(expiry);
      expiry = setTimeout(clearDraft, expires - Date.now());
      return d.profile ? { ...d, profile: currentProfile(d.profile) } : d;
    }
  } catch {
    /* Expired, invalid or unavailable. */
  }
  clearDraft();
  return null;
}
