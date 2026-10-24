import { MAX_CLASSROOM_FILE_BYTES } from "./classroom-access.ts";
import { ApplicationError } from "./errors.ts";

/** Bound the complete multipart body even when Content-Length is absent or false. */
export async function readClassroomUpload(request: Request): Promise<File> {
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
  return file;
}
