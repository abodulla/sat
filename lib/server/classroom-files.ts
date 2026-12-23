import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { kvGet, kvSet, kvDel, type Account } from "../cloud";
import type { ClassroomFile } from "../academy";
import { editClassroom, getRoomForUser } from "../classrooms";
import { ApplicationError } from "./errors";
import { verifyUploadBytes } from "./classroom-upload";
import {
  classroomFileName,
  validateClassroomFile,
  requireClassroomOwner,
  MAX_CLASSROOM_FILES,
  MAX_CLASSROOM_FILE_BYTES,
} from "./classroom-access";

type StoredFile = { metadata: ClassroomFile; chunks: number; sha256: string };
// Bounded commands fit Redis REST limits even after base64/JSON encoding.
const CHUNK_BYTES = 192 * 1024;
const MAX_CHUNKS = Math.ceil(MAX_CLASSROOM_FILE_BYTES / CHUNK_BYTES);
const fileKey = (roomId: string, fileId: string) =>
  `academy-file:${roomId}:${fileId}`;
const validId = (id: string) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);

/** File bytes use the same private storage boundary as classroom records. */
export async function uploadClassroomFile(
  roomId: string,
  user: Account,
  file: File,
  material: Pick<ClassroomFile, "lesson" | "kind" | "private">,
) {
  const { room } = await getRoomForUser(roomId, user);
  requireClassroomOwner(room, user);
  if ((room.files?.length ?? 0) >= MAX_CLASSROOM_FILES) {
    throw new ApplicationError(
      "A classroom can hold up to 30 files. Remove an older file first.",
      400,
    );
  }
  const name = classroomFileName(file.name);
  const contentType = file.type.toLowerCase();
  validateClassroomFile(name, contentType, file.size);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length !== file.size || bytes.length > MAX_CLASSROOM_FILE_BYTES) {
    throw new ApplicationError("File size is invalid.", 400);
  }
  verifyUploadBytes(contentType, bytes);
  const metadata: ClassroomFile = {
    ...material,
    id: randomUUID(),
    name,
    size: bytes.length,
    contentType,
    createdAt: new Date().toISOString(),
    uploadedBy: user.id,
  };
  const key = fileKey(roomId, metadata.id);
  const chunkCount = Math.ceil(bytes.length / CHUNK_BYTES);
  const writtenKeys: string[] = [];
  try {
    for (let index = 0; index < chunkCount; index++) {
      const chunkKey = `${key}:chunk:${index}`;
      await kvSet(
        chunkKey,
        bytes
          .subarray(index * CHUNK_BYTES, (index + 1) * CHUNK_BYTES)
          .toString("base64"),
      );
      writtenKeys.push(chunkKey);
    }
    await kvSet(key, {
      metadata,
      chunks: chunkCount,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    } satisfies StoredFile);
    writtenKeys.push(key);
    // Atomically publish metadata only after all private file chunks exist.
    await editClassroom(roomId, (current) => {
      requireClassroomOwner(current, user);
      if ((current.files?.length ?? 0) >= MAX_CLASSROOM_FILES)
        throw new ApplicationError("Classroom file limit reached.", 400);
      current.files = [...(current.files ?? []), metadata];
      return { result: null, changed: true };
    });
  } catch (error) {
    await Promise.allSettled(
      writtenKeys.map((writtenKey) => kvDel(writtenKey)),
    );
    throw error;
  }
  return metadata;
}

export async function downloadClassroomFile(
  roomId: string,
  fileId: string,
  user: Account,
  revision: string | null,cover?:{id:string;center:string},
) {
  if (!validId(fileId)) throw new ApplicationError("File not found.", 404);
  async function checkAccess() {
    const { room, role } = cover?{room:await (await import("./program")).coverFile(user,cover.center,cover.id,roomId,fileId),role:"cover"}:await getRoomForUser(roomId, user);
    const metadata = room.files?.find(file => file.id === fileId);
    if (!metadata || (role !== "teacher" && (metadata.private || (metadata.revision ?? null) !== revision)))
      throw new ApplicationError("File not found.", 404);
    return { metadata, room };
  }
  const { metadata, room } = await checkAccess();
  const stored = await kvGet<StoredFile>(fileKey(roomId, fileId));
  if (
    !stored ||
    stored.metadata.id !== metadata.id ||
    stored.metadata.uploadedBy !== room.teacherId
  ) {
    throw new ApplicationError("File not found.", 404);
  }
  if (
    !Number.isInteger(stored.chunks) ||
    stored.chunks < 1 ||
    stored.chunks > MAX_CHUNKS ||
    metadata.size > MAX_CLASSROOM_FILE_BYTES
  ) {
    throw new ApplicationError("File is unavailable.", 503);
  }
  const chunks = await Promise.all(
    Array.from({ length: stored.chunks }, (_, index) =>
      kvGet<string>(`${fileKey(roomId, fileId)}:chunk:${index}`),
    ),
  );
  if (
    chunks.some(
      (chunk) =>
        typeof chunk !== "string" ||
        chunk.length > Math.ceil(CHUNK_BYTES / 3) * 4,
    )
  ) {
    throw new ApplicationError("File is unavailable.", 503);
  }
  const bytes = Buffer.concat(
    chunks.map((chunk) => Buffer.from(chunk!, "base64")),
  );
  if (
    bytes.length !== metadata.size ||
    bytes.length > MAX_CLASSROOM_FILE_BYTES ||
    createHash("sha256").update(bytes).digest("hex") !== stored.sha256
  ) {
    throw new ApplicationError("File is unavailable.", 503);
  }
  // A teacher may have revoked sharing or removed the learner during a chunked read.
  await checkAccess();
  return { metadata, bytes };
}

export async function changeClassroomFileAccess(
  roomId: string, fileId: string, user: Account, input: Record<string, unknown>,
) {
  const hidden = input.private;
  if (!validId(fileId) || typeof hidden !== "boolean")
    throw new ApplicationError("Choose a valid file and sharing scope.");
  return editClassroom(roomId, room => {
    requireClassroomOwner(room, user);
    const file = room.files?.find(item => item.id === fileId);
    if (!file) throw new ApplicationError("File not found.", 404);
    if ((file.revision ?? null) !== input.revision)
      throw new ApplicationError("Sharing changed. Reload the lesson and try again.", 409);
    if (!!file.private === hidden) return { result: file, changed: false };
    file.private = hidden;
    file.revision = randomUUID();
    return { result: file, changed: true };
  });
}

export async function deleteClassroomFile(
  roomId: string,
  fileId: string,
  user: Account,
) {
  const { room } = await getRoomForUser(roomId, user);
  requireClassroomOwner(room, user);
  if (!validId(fileId) || !room.files?.some((file) => file.id === fileId)) {
    throw new ApplicationError("File not found.", 404);
  }
  const key = fileKey(roomId, fileId);
  const stored = await kvGet<StoredFile>(key);
  await editClassroom(roomId, (current) => {
    requireClassroomOwner(current, user);
    if (!current.files?.some((file) => file.id === fileId))
      throw new ApplicationError("File not found.", 404);
    current.files = current.files.filter((file) => file.id !== fileId);
    return { result: null, changed: true };
  });
  if (
    stored &&
    Number.isInteger(stored.chunks) &&
    stored.chunks > 0 &&
    stored.chunks <= MAX_CHUNKS
  ) {
    await Promise.all(
      Array.from({ length: stored.chunks }, (_, index) =>
        kvDel(`${key}:chunk:${index}`),
      ),
    );
  }
  await kvDel(key);
}

export { readLessonUpload } from "./classroom-upload";
