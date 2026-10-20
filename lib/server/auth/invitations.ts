import { createHash, timingSafeEqual } from "node:crypto";
import { normalizeInstructorInvitation } from "../../roles.ts";
// Only the administrator can set INSTRUCTOR_INVITE_CODE on the server.
export function validInstructorCode(
  value: unknown,
  configuredCode = process.env.INSTRUCTOR_INVITE_CODE,
): boolean {
  const configured = normalizeInstructorInvitation(configuredCode);
  const supplied = normalizeInstructorInvitation(value);
  if (
    !configured ||
    configured.length < 12 ||
    !supplied ||
    supplied.length > 128
  )
    return false;
  return timingSafeEqual(
    createHash("sha256").update(supplied).digest(),
    createHash("sha256").update(configured).digest(),
  );
}
