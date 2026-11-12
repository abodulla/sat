/** Account permissions are persistent, independent of per-classroom membership. */
export type AccountRole = "student" | "instructor" | "admin";
export const isInstructor = (role: AccountRole | null | undefined): boolean =>
  role === "instructor";
export const canCreateClassroom = isInstructor;
export const canJoinClassroom = (
  role: AccountRole | null | undefined,
): boolean => role === "student";
export function requestedRole(input: unknown): AccountRole | null {
  if (input === undefined || input === "student") return "student";
  if (input === "instructor") return "instructor";
  return null;
}
/** Legacy account migration: only existing owners are grandfathered as instructors. */
export function legacyRole(hasOwnedClassroom: boolean): AccountRole {
  return hasOwnedClassroom ? "instructor" : "student";
}

/** Normalize invitations pasted from messages or emails (spaces, case and dashes). */
export function normalizeInstructorInvitation(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 256) return null;
  return input
    .normalize("NFKC")
    .replace(/[\s\u200B-\u200D\uFEFF-]/g, "")
    .toUpperCase();
}

/** Primary learning track is separate from authority; students may switch tracks. */
export type ExamTrack = "sat" | "est-i" | "act";
export function parseExamTrack(input: unknown): ExamTrack | null {
  return input === "sat" || input === "est-i" || input === "act" ? input : null;
}
