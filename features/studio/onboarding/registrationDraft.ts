import {
  isSatExperience,
  validGraduationYear,
  type StudentAcademicProfile,
} from "../../../lib/domain/account-profile.ts";
import { isReportedSatSource } from "../../../lib/domain/reported-sat-baseline.ts";
import {
  currentProfile,
  explanations,
  methods,
  validSignupProfile,
  type SignupProfile,
  type AccountSetup,
} from "../../../lib/domain/account-setup.ts";
import type { WorkspaceExperience } from "@/lib/domain/workspace-experience";
import type { BaselineDraft } from "../ReportedBaselineFields";

// Public drafts are opt-in and scoped to this tab. Never resume a private
// link's draft from the public form, or vice versa.
export const publicDraftTag = "public:v1";
const key = "sat-registration-v1";
const ttl = 30 * 60 * 1000;
let expiry: ReturnType<typeof setTimeout> | undefined;
export type RegistrationDraft = {
  invitationTag: string;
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

const draftFields = new Set<string>([
  "invitationTag", "role", "step", "profile", "name", "email", "academicProfile", "target", "date",
  "days", "minutes", "baseline", "workspace", "reading", "math", "method",
  "explanation", "organization", "specialty", "preference", "qualification",
  "coordinator", "documentation",
] satisfies Array<keyof RegistrationDraft>);

function knownFields(draft: RegistrationDraft) {
  return Object.keys(draft).every(k => draftFields.has(k)) &&
    // Legacy drafts cannot prove which invitation owned the saved profile.
    (draft.invitationTag === publicDraftTag ||
      (typeof draft.invitationTag === "string" && /^v1:[a-f0-9]{64}$/.test(draft.invitationTag))) &&
    (draft.profile === undefined || validSignupProfile(draft.profile, draft.role)) &&
    draft.academicProfile &&
    typeof draft.academicProfile === "object" &&
    !Array.isArray(draft.academicProfile) &&
    Object.keys(draft.academicProfile).every(k => k === "graduationYear" || k === "satExperience") &&
    (draft.baseline === undefined || (
      draft.baseline && Object.keys(draft.baseline).every(k => ["source", "rw", "math", "date"].includes(k))
    ));
}

// A non-redeemable, domain-separated digest binds an opt-in draft to the
// invitation that opened it. Only the server can authorize a registration.
export async function invitationTag(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return undefined;
  const bytes = new TextEncoder().encode("sat-registration-draft:" + token);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return "v1:" + Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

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
    if (!knownFields(draft)) return false;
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
      knownFields(d) &&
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
      (!d.method || Object.hasOwn(methods, d.method)) &&
      (!d.explanation || Object.hasOwn(explanations, d.explanation)) &&
      (d.academicProfile.graduationYear === undefined ||
        validGraduationYear(d.academicProfile.graduationYear) ||
        // A student may have refreshed partway through typing their year.
        (d.step <= 2 && Number.isFinite(d.academicProfile.graduationYear))) &&
      (d.academicProfile.satExperience === undefined ||
        isSatExperience(d.academicProfile.satExperience)) &&
      (d.baseline === undefined ||
        (d.role === "student" && d.baseline &&
          isReportedSatSource(d.baseline.source) &&
          Object.keys(d.baseline).length === 4 &&
          [d.baseline.date, d.baseline.rw, d.baseline.math].every(
            (v) => typeof v === "string" && v.length <= 32,
          )))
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
