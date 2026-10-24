import type { Classroom } from "../academy.ts";
import type { AccountRole } from "../roles.ts";
import { ApplicationError } from "./errors.ts";

export type ClassroomActor = { id: string; role?: AccountRole };

/** Membership alone never grants an instructor access to another instructor's room. */
export function classroomRole(
  room: Classroom,
  user: ClassroomActor,
): "teacher" | "student" | null {
  if (user.role === "instructor" && room.teacherId === user.id)
    return "teacher";
  if (
    user.role === "student" &&
    room.teacherId !== user.id &&
    room.members.some((member) => member.id === user.id)
  )
    return "student";
  return null;
}

export function requireClassroomOwner(room: Classroom, user: ClassroomActor) {
  if (classroomRole(room, user) !== "teacher") {
    throw new ApplicationError(
      "Only this classroom's instructor can make this change.",
      403,
    );
  }
}

export function classroomMembershipStatus(
  room: Classroom,
  user: ClassroomActor,
) {
  if (classroomRole(room, user)) return "approved" as const;
  if (
    user.role === "student" &&
    room.pendingMembers?.some((member) => member.id === user.id)
  )
    return "pending" as const;
  return null;
}

export const MAX_CLASSROOM_FILE_BYTES = 1024 * 1024;
export const MAX_CLASSROOM_FILES = 30;
const fileTypes: Record<string, string[]> = {
  "application/pdf": ["pdf"],
  "text/plain": ["txt"],
  "text/csv": ["csv"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/webp": ["webp"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
    "docx",
  ],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [
    "pptx",
  ],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ["xlsx"],
};

export function classroomFileName(input: string): string {
  const name = input.split(/[\\/]/).at(-1) ?? "";
  return name
    .replace(/[^a-zA-Z0-9._() -]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120);
}

export function validateClassroomFile(
  name: string,
  contentType: string,
  size: number,
) {
  if (
    !name ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > MAX_CLASSROOM_FILE_BYTES
  ) {
    throw new ApplicationError("Choose a nonempty file up to 1 MiB.", 400);
  }
  const extension = name.split(".").at(-1)?.toLowerCase();
  if (!extension || !fileTypes[contentType]?.includes(extension)) {
    throw new ApplicationError(
      "Allowed files: PDF, TXT, CSV, PNG, JPEG, WebP, DOCX, PPTX, and XLSX.",
      400,
    );
  }
}
