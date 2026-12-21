import "server-only";
import { operationId } from "./operation-id";
import { assertQuestionSafety } from "./catalog-review";
import type { Account } from "./auth/accounts";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { ApplicationError } from "./errors";
import {
  validateTeacherQuestion, snapshotBankQuestion, MAX_TEACHER_QUESTIONS,
  type TeacherQuestion,
} from "../domain/teacher-bank";

const key = (userId: string) => "teacher-bank:" + userId;
const versionKey = (userId: string, id: string, version: number) =>
  key(userId) + ":version:" + id + ":" + version;
export function requireInstructor(user: Account) {
  if (user.role !== "instructor")
    throw new ApplicationError("Instructor access required.", 403);
}
export async function getTeacherBank(user: Account): Promise<TeacherQuestion[]> {
  requireInstructor(user);
  return (await kvGet<TeacherQuestion[]>(key(user.id))) ?? [];
}
export async function getTeacherVersion(user: Account, id: string, version: number) {
  const active = (await getTeacherBank(user)).find(q => q.id === id);
  if (!active || !Number.isSafeInteger(version) || version < 1 || version >= active.version)
    throw new ApplicationError("Unknown earlier question version.", 404);
  const snapshot = await kvGet<TeacherQuestion>(versionKey(user.id, id, version));
  if (!snapshot) throw new ApplicationError("This version predates saved comparisons.", 404);
  return snapshot;
}
/** Conditional persistence prevents accidental lost questions under concurrent edits. */
export async function changeTeacherBank(
  user: Account,
  action: "create" | "update" | "archive",
  raw: Record<string, unknown>,
): Promise<TeacherQuestion> {
  requireInstructor(user);
  const id = action === "create" ? operationId("teacher-bank:" + user.id, raw.operation)
    : typeof raw.id === "string" ? raw.id : "";
  const expectedVersion=raw.expectedVersion;
  if(action !== "create" &&
      (!Number.isSafeInteger(expectedVersion) || (expectedVersion as number)<1))
    throw new ApplicationError(
      "This question editor is outdated. Reload the question before changing it.",428);
  const draft = action === "archive" ? null : validateTeacherQuestion(raw);
  if (draft) assertQuestionSafety(draft);
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await kvGet<TeacherQuestion[]>(key(user.id));
    if (!previous) {
      const seeded = await kvSetNX(key(user.id), []);
      if (seeded) continue;
      continue;
    }
    const existing = previous.find(q => q.id === id);
    if (action === "create" && existing) {
      if (existing.version === 1 &&
          JSON.stringify(validateTeacherQuestion(existing)) === JSON.stringify(draft)) return existing;
      throw new ApplicationError("This draft is already saved. Reload the bank before editing it.", 409);
    }
    if (action !== "create" && !existing)
      throw new ApplicationError("Question not found in your bank.", 404);
    if(action !== "create" && existing!.version!==expectedVersion)
      throw new ApplicationError(
        "This question was changed in another tab. Review the latest version before saving.",409);
    if(action !== "create" && existing!.status==="archived")
      throw new ApplicationError("Archived questions cannot be changed or archived again.",409);
    if (action === "create" && previous.length >= MAX_TEACHER_QUESTIONS)
      throw new ApplicationError("Your question bank is full (150 questions).", 400);
    // Archive only the committed predecessor. Concurrent writers see the same
    // predecessor, and a failed CAS can never expose an uncommitted draft.
    if (action !== "create" && existing)
      await kvSetNX(versionKey(user.id, id, existing.version), existing);
    const now = new Date().toISOString();
    const question: TeacherQuestion = action === "create"
      ? { ...draft!, id, version: 1, createdAt: now, updatedAt: now }
      : action === "archive"
        ? { ...existing!, status: "archived", version: existing!.version + 1, updatedAt: now }
        : { ...draft!, id, version: existing!.version + 1, createdAt: existing!.createdAt, updatedAt: now };
    const next = action === "create"
      ? [...previous, question]
      : previous.map(q => q.id === id ? question : q);
    if (await kvCompareAndSet(key(user.id), previous, next)) return question;
  }
  throw new ApplicationError("The question bank changed during saving. Please retry.", 409);
}
export async function publishedBankSnapshots(user: Account, ids: unknown) {
  requireInstructor(user);
  if (!Array.isArray(ids) || ids.length > 40 ||
      ids.some(x => typeof x !== "string" || x.length > 100) ||
      new Set(ids).size !== ids.length)
    throw new ApplicationError("Invalid saved question selection.", 400);
  const bank = await getTeacherBank(user);
  return ids.map((id: string) => {
    const question = bank.find(x => x.id === id);
    if (!question) throw new ApplicationError("Saved question unavailable.", 404);
    assertQuestionSafety(question);
    try { return snapshotBankQuestion(question); }
    catch (error) { throw new ApplicationError((error as Error).message, 400); }
  });
}
