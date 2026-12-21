/** Account permissions are persistent, independent of per-classroom membership. */
export type AccountRole = "student" | "instructor" | "parent" | "center" | "admin";
export const isInstructor = (role: AccountRole | null | undefined): boolean =>
  role === "instructor";
export const canCreateClassroom = isInstructor;
export const canJoinClassroom = (
  role: AccountRole | null | undefined,
): boolean => role === "student";
export const canUseStudyAgent = (role: AccountRole | null | undefined): boolean =>
  role === "student" || role === "instructor";
export function requestedRole(input: unknown): AccountRole | null {
  if (input === undefined || input === "student") return "student";
  if (input === "instructor") return "instructor";
  if (input === "parent") return "parent";
  if (input === "center") return "center";
  return null;
}
/** Legacy account migration: only existing owners are grandfathered as instructors. */
export function legacyRole(hasOwnedClassroom: boolean): "student" | "instructor" {
  return hasOwnedClassroom ? "instructor" : "student";
}

/** SAT is the only available learning track. Account roles are verified separately. */
export type ExamTrack = "sat";
export function parseExamTrack(input: unknown): ExamTrack | null {
  return input === "sat" ? input : null;
}
