import "server-only";
import { randomUUID } from "node:crypto";
import type { Account } from "./auth/accounts";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { ApplicationError } from "./errors";
import {
  validateTeacherQuestion, snapshotBankQuestion, MAX_TEACHER_QUESTIONS,
  type TeacherQuestion,
} from "../domain/teacher-bank";

const key = (userId: string) => "teacher-bank:" + userId;
export function requireInstructor(user: Account) {
  if (user.role !== "instructor")
    throw new ApplicationError("Instructor access required.", 403);
}
export async function getTeacherBank(user: Account): Promise<TeacherQuestion[]> {
  requireInstructor(user);
  return (await kvGet<TeacherQuestion[]>(key(user.id))) ?? [];
}
/** Conditional persistence prevents accidental lost questions under concurrent edits. */
export async function changeTeacherBank(
  user: Account,
  action: "create" | "update" | "archive",
  raw: Record<string, unknown>,
): Promise<TeacherQuestion> {
  requireInstructor(user);
  const id = typeof raw.id === "string" ? raw.id : "";
  const expectedVersion=raw.expectedVersion;
  if(action !== "create" &&
      (!Number.isSafeInteger(expectedVersion) || (expectedVersion as number)<1))
    throw new ApplicationError(
      "This question editor is outdated. Reload the question before changing it.",428);
  const draft = action === "archive" ? null : validateTeacherQuestion(raw);
  for (let attempt = 0; attempt < 8; attempt++) {
    const previous = await kvGet<TeacherQuestion[]>(key(user.id));
    if (!previous) {
      const seeded = await kvSetNX(key(user.id), []);
      if (seeded) continue;
      continue;
    }
    const existing = previous.find(q => q.id === id);
    if (action !== "create" && !existing)
      throw new ApplicationError("Question not found in your bank.", 404);
    if(action !== "create" && existing!.version!==expectedVersion)
      throw new ApplicationError(
        "This question was changed in another tab. Review the latest version before saving.",409);
    if(action !== "create" && existing!.status==="archived")
      throw new ApplicationError("Archived questions cannot be changed or archived again.",409);
    if (action === "create" && previous.length >= MAX_TEACHER_QUESTIONS)
      throw new ApplicationError("Your question bank is full (150 questions).", 400);
    const now = new Date().toISOString();
    const question: TeacherQuestion = action === "create"
      ? { ...draft!, id: randomUUID(), version: 1, createdAt: now, updatedAt: now }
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
    try { return snapshotBankQuestion(question); }
    catch (error) { throw new ApplicationError((error as Error).message, 400); }
  });
}
