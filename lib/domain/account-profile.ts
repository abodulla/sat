export class AccountProfileError extends Error {
  readonly status: 400 | 401 | 409;
  constructor(message: string, status: 400 | 401 | 409) {
    super(message);
    this.name = "AccountProfileError";
    this.status = status;
  }
}

export function validAccountName(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= 2 &&
    value.trim().length <= 60 &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

export function parseAccountProfileInput(input: Record<string, unknown>) {
  if (
    Object.keys(input).some((key) => key !== "name" && key !== "expectedName")
  )
    throw new AccountProfileError(
      "Only your display name can be changed here.",
      400,
    );
  if (!validAccountName(input.name))
    throw new AccountProfileError(
      "Your name must contain 2–60 characters without line breaks.",
      400,
    );
  if (typeof input.expectedName !== "string" || input.expectedName.length > 120)
    throw new AccountProfileError(
      "Load your current account name before saving.",
      400,
    );
  return { name: input.name.trim(), expectedName: input.expectedName };
}

/** Merge one field into the latest account; no role or credential fields come from the request. */
export function changeAccountName<
  T extends { id: string; name: string; sessionVersion?: number },
>(
  current: T | null,
  actor: { id: string; sessionVersion?: number },
  input: { name: string; expectedName: string },
): { result: T; next?: T } {
  if (
    !current ||
    current.id !== actor.id ||
    (current.sessionVersion ?? 0) !== (actor.sessionVersion ?? 0)
  )
    throw new AccountProfileError(
      "Your session changed. Sign in again before editing your profile.",
      401,
    );
  // A lost success response can safely be retried with the original expected name.
  if (current.name === input.name) return { result: current };
  if (current.name !== input.expectedName)
    throw new AccountProfileError(
      "Your account name changed elsewhere. Load the current name before saving your changes.",
      409,
    );
  const next = { ...current, name: input.name };
  return { next, result: next };
}

export const SAT_EXPERIENCE_OPTIONS = [
  { value: "new", label: "I am new to the SAT" },
  { value: "preparing", label: "I have started preparing" },
  { value: "previously-tested", label: "I have taken the SAT before" },
] as const;

export type SatExperience = (typeof SAT_EXPERIENCE_OPTIONS)[number]["value"];

export type StudentAcademicProfile = {
  graduationYear?: number;
  satExperience?: SatExperience;
};

export function validGraduationYear(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) &&
    value >= 2000 && value <= 2100;
}

export function isSatExperience(value: unknown): value is SatExperience {
  return SAT_EXPERIENCE_OPTIONS.some((option) => option.value === value);
}

export type StudentProfile = StudentAcademicProfile & {
  location?: string;
  photo?: string;
};

export function normalizeStudentProfile(value: unknown): { studentProfile?: StudentProfile } {
  if (!value || typeof value !== "object") return {};
  const { location, photo, graduationYear, satExperience } = value as Record<string, unknown>;
  const profile: StudentProfile = {};
  if (validGraduationYear(graduationYear)) profile.graduationYear = graduationYear;
  if (isSatExperience(satExperience)) profile.satExperience = satExperience;
  if (typeof location === "string" && location.trim() && location.length <= 100 &&
      !/[\u0000-\u001f\u007f]/.test(location)) {
    profile.location = location.trim();
  }
  if (typeof photo === "string" && photo.length <= 28_000 &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
    profile.photo = photo;
  }
  return Object.keys(profile).length ? { studentProfile: profile } : {};
}
