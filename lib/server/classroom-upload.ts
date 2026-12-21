import { MAX_CLASSROOM_FILE_BYTES } from "./classroom-access.ts";
import { ApplicationError } from "./errors.ts";
import type { ClassroomFile } from "../academy.ts";

/** Bound the complete multipart body even when Content-Length is absent or false. */
export async function readClassroomUpload(request: Request) {
  return (await readLessonUpload(request)).file;
}

export async function readLessonUpload(request: Request) {
  const limit = MAX_CLASSROOM_FILE_BYTES + 64 * 1024;
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > limit) {
    throw new ApplicationError(
      "Upload is too large. Maximum file size is 1 MiB.",
      413,
    );
  }
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    throw new ApplicationError("Choose a file using the upload form.", 400);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApplicationError("Choose a file to upload.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new ApplicationError(
        "Upload is too large. Maximum file size is 1 MiB.",
        413,
      );
    }
    chunks.push(value);
  }
  const requestBody = Buffer.concat(chunks);
  let form: FormData;
  try {
    form = await new Request("http://classroom-upload.local", {
      method: "POST",
      headers: { "content-type": contentType },
      body: requestBody,
    }).formData();
  } catch {
    throw new ApplicationError("The upload form is invalid.", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File))
    throw new ApplicationError("Choose a file to upload.", 400);
  const lesson = form.get("lesson") ?? "";
  const kind = form.get("kind") ?? "Lesson";
  const visibility = form.get("visibility") ?? "classroom";
  if (typeof lesson !== "string" || lesson.length > 100 || /[\r\n]/.test(lesson) ||
      (kind !== "Lesson" && kind !== "Worksheet" && kind !== "Worked example") ||
      (visibility !== "classroom" && visibility !== "private"))
    throw new ApplicationError("Check the lesson, material type and sharing scope.");
  const material: Pick<ClassroomFile, "lesson" | "kind" | "private"> = {
    lesson: lesson.trim(), kind, private: visibility === "private",
  };
  return { file, material };
}

/** Reject obvious type mismatches. These bytes are served only as attachments. */
export function verifyUploadBytes(type: string, data: Buffer) {
  const begins = (prefix: string) => data.subarray(0, prefix.length).toString("latin1") === prefix;
  const valid = type === "application/pdf" ? begins("%PDF-")
    : type === "image/png" ? begins("\x89PNG\r\n\x1a\n")
    : type === "image/jpeg" ? begins("\xff\xd8\xff")
    : type === "image/webp" ? begins("RIFF") && data.subarray(8,12).toString() === "WEBP"
    : type === "text/plain" || type === "text/csv" ? !data.includes(0)
    : type.startsWith("application/vnd.openxmlformats-officedocument.") &&
      begins("PK\x03\x04") && data.includes("[Content_Types].xml") &&
      data.includes(type.includes("wordprocessingml") ? "word/document.xml" :
                    type.includes("presentationml") ? "ppt/presentation.xml" : "xl/workbook.xml");
  if (!valid) throw new ApplicationError("The file contents do not match its format.");
}
