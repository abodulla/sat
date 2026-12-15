import { request } from "./api.ts";
import {
  CENTER_ENROLLMENT_DISCLOSURE,
  type CenterJoinPreview,
} from "../domain/center-management.ts";

/** Both student entry points must disclose center access before creating an enrollment request. */
export async function requestClassroomEnrollment(
  code: string,
  confirmDisclosure: (message: string) => boolean,
  accountId?: string,
) {
  const { preview } = await request<{ preview: CenterJoinPreview }>(
    "/api/classrooms",
    "POST",
    {
      action: "join-preview",
      code,
    },
    { accountId },
  );
  if (
    preview.center &&
    !confirmDisclosure(
      `${preview.name} is managed by ${preview.center.name}.\n\n${CENTER_ENROLLMENT_DISCLOSURE}\n\nRequest enrollment with this understanding?`,
    )
  )
    return null;
  return request<{ id: string; status: "pending" | "approved" }>(
    "/api/classrooms",
    "POST",
    {
      action: "join",
      code,
      ...(preview.center
        ? {
            centerConsent: {
              centerId: preview.center.id,
              version: preview.center.disclosureVersion,
            },
          }
        : {}),
    },
    { accountId },
  );
}
