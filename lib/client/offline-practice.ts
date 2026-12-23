import { practiceDraft } from "../domain/practice-draft.ts";
import { MATH_CATEGORIES, RW_CATEGORIES } from "../domain/types.ts";
import type { PracticeSetup } from "../../features/studio/model.ts";
import type { PublicQuestion } from "../questions.ts";

export const OFFLINE_LIMIT = 3;
const PREFIX = "sat-offline-practice-v1:";
const bank = "sat-bank-v1:";
export const offlineKey = (owner: string) => PREFIX + owner;
export type LocalSet = {
  session: PracticeSetup & { id: string; questions: PublicQuestion[] };
  openedAt: number;
  submittedAt?: number;
};

export function clearOfflinePractice(keepAccountId?: string, device?: Storage) {
  try {
    const storage = device ?? localStorage;
    // Storage key order may change after each removal. Snapshot it first
    // so deleting one owner's draft cannot hide a sibling bank or queue.
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) {
      if (
        key &&
        [PREFIX, bank].some(
          (prefix) =>
            key.startsWith(prefix) &&
            (!keepAccountId || key !== prefix + keepAccountId),
        )
      )
        storage.removeItem(key);
    }
  } catch {
    /* Storage may be disabled. Online practice still works. */
  }
}

// Never cache grading data or trust a restored question to provide an answer key.
function questionForDevice(q: PublicQuestion): PublicQuestion {
  if (
    !q ||
    !["rw", "math"].includes(q.section) ||
    ![...RW_CATEGORIES, ...MATH_CATEGORIES].includes(q.category) ||
    typeof q.prompt !== "string" ||
    typeof q.difficulty !== "string" ||
    (q.passage != null && typeof q.passage !== "string") ||
    (q.skill !== undefined && typeof q.skill !== "string") ||
    !Array.isArray(q.options) ||
    q.options.length !== 4 ||
    q.options.some((a) => typeof a !== "string")
  )
    throw Error("Invalid downloaded question.");
  return {
    id: q.id,
    section: q.section,
    category: q.category,
    skill: q.skill,
    difficulty: q.difficulty,
    passage: q.passage ?? "",
    prompt: q.prompt,
    options: q.options,
  };
}

function checkedSet({ session, openedAt, submittedAt }: LocalSet): LocalSet {
  if (
    !session ||
    !Array.isArray(session.questions) ||
    session.kind ||
    session.freshOnly ||
    !Number.isSafeInteger(openedAt) ||
    openedAt < session.start ||
    (submittedAt !== undefined &&
      (!session.start ||
        !Number.isSafeInteger(submittedAt) ||
        submittedAt < session.start))
  )
    throw Error("Invalid offline practice.");
  const questions = session.questions.map(questionForDevice);
  const draft = practiceDraft({
    ...session,
    guesses: session.guesses ?? [],
    questionIds: questions.map((q) => q.id),
    // A prepared set has no running clock until the student starts.
    start: session.start === 0 ? 1 : session.start,
  });
  if (!draft) throw Error("Invalid offline draft.");
  return {
    session: {
      ...draft,
      offline: true,
      start: session.start,
      questions,
      count: questions.length,
    },
    openedAt,
    submittedAt,
  };
}

export function readSets(
  owner: string,
  storage: Storage = localStorage,
): LocalSet[] {
  const raw = storage.getItem(offlineKey(owner));
  if (!raw) return [];
  const value = JSON.parse(raw);
  if (
    value?.owner !== owner ||
    !Array.isArray(value.sets) ||
    value.sets.length > OFFLINE_LIMIT
  )
    throw Error("Could not read offline practice for this account.");
  const sets: LocalSet[] = value.sets.map(checkedSet);
  if (new Set(sets.map((row) => row.session.id)).size !== sets.length)
    throw Error("Duplicate offline set.");
  return sets;
}

// A stale tab must not recreate removed data or replace queued answers.
export function replaceSet(
  owner: string,
  before: LocalSet | null,
  after: LocalSet | null,
  storage: Storage = localStorage,
) {
  const current = readSets(owner, storage);
  const id = before?.session.id ?? after?.session.id;
  const found = current.find((row) => row.session.id === id);
  if (
    !id ||
    JSON.stringify(found ?? null) !==
      JSON.stringify(before ? checkedSet(before) : null) ||
    (after && (after.session.id !== id || before?.submittedAt !== undefined))
  ) {
    throw Error("This offline set changed in another tab. Reopen Practice.");
  }
  const sets = current.filter((row) => row.session.id !== id);
  if (after) sets.push(checkedSet(after));
  if (sets.length > OFFLINE_LIMIT)
    throw Error("Finish or remove a downloaded set first.");
  if (sets.length)
    storage.setItem(offlineKey(owner), JSON.stringify({ owner, sets }));
  else storage.removeItem(offlineKey(owner));
  return sets;
}
