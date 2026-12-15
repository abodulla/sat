import { validTarget } from "./scores.ts";
import { emptyData } from "./workspace.ts";
import type { Data } from "./types.ts";
import { parseReportedSatBaseline, reportedBaselineRecord, type ReportedSatBaseline } from "./reported-sat-baseline.ts";
import { isSatExperience, normalizeStudentProfile, validGraduationYear, type StudentAcademicProfile } from "./account-profile.ts";

export type StudentOnboarding = StudentAcademicProfile & {
  photo?: string;
  target: number;
  targetDate?: string;
  weekdayMinutes: number[];
  reportedBaseline?: ReportedSatBaseline;
};

/** Do not accept arbitrary workspace records from unauthenticated registration. */
export function studentOnboardingWorkspace(value: unknown, name: string): Data | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !["target","targetDate","weekdayMinutes","graduationYear","satExperience","reportedBaseline","photo"].includes(key))) return null;
  const profile = normalizeStudentProfile({
    graduationYear: input.graduationYear, satExperience: input.satExperience, photo: input.photo,
  });
  if (input.photo !== undefined && !profile.studentProfile?.photo) return null;
  if (input.graduationYear !== undefined && !validGraduationYear(input.graduationYear)) return null;
  if (input.satExperience !== undefined && !isSatExperience(input.satExperience)) return null;
  if (typeof input.target !== "number" || !validTarget(input.target)) return null;
  if (!Array.isArray(input.weekdayMinutes) || input.weekdayMinutes.length !== 7 ||
      !input.weekdayMinutes.every(n => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 180) ||
      !input.weekdayMinutes.some(n => n > 0)) return null;
  let targetDate: string | undefined;
  if (input.targetDate !== undefined) {
    if (typeof input.targetDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) return null;
    const parsed = new Date(input.targetDate + "T00:00:00Z");
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== input.targetDate ||
        input.targetDate < new Date(Date.now() - 12 * 3600_000).toISOString().slice(0,10) || input.targetDate > "2100-12-31") return null;
    targetDate = input.targetDate;
  }
  const baseline = input.reportedBaseline === undefined ? null : parseReportedSatBaseline(input.reportedBaseline);
  if (input.reportedBaseline !== undefined && !baseline) return null;
  return {
    ...emptyData(),
    ...(baseline ? { tests: [reportedBaselineRecord(baseline)] } : {}),
    name,
    target: input.target,
    ...profile,
    studyPreferences: {
      weekdayMinutes: [...input.weekdayMinutes] as number[],
      ...(targetDate ? { targetDate } : {}),
    },
  };
}
