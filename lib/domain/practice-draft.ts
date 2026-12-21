import { readReflections, type Reflections } from "./practice-reflection.ts";
import type { Section } from "./types.ts";

export type PracticeDraft = {
  reflections?: Reflections;
  id: string;
  kind?: "diagnostic";
  section: Section | "all";
  category: string;
  difficulty: "easy" | "medium" | "hard" | "all";
  skill?: string;
  freshOnly?: boolean;
  questionIds: string[];
  answers: Record<string, number>;
  guesses: string[];
  assisted?: string[];
  index: number;
  start: number;
  timerMinutes: number;
};

export function practiceDraft(
  value: PracticeDraft | undefined,
): PracticeDraft | undefined {
  if (!value) return;
  const {
    id,
    kind,
    section,
    category,
    difficulty,
    skill,
    freshOnly,
    questionIds,
    answers,
    guesses,
    index,
    start,
    timerMinutes,
  } = value;
  if (
    typeof id !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(id) ||
    !["rw", "math", "all"].includes(section) ||
    typeof category !== "string" ||
    category.length > 100 ||
    !["easy", "medium", "hard", "all"].includes(difficulty) ||
    !Array.isArray(questionIds) ||
    !questionIds.length ||
    questionIds.length > 27 ||
    new Set(questionIds).size !== questionIds.length ||
    questionIds.some(
      (q) => typeof q !== "string" || !/^[a-z0-9_-]{1,100}$/i.test(q),
    ) ||
    !Number.isSafeInteger(index) ||
    index < 0 ||
    index >= questionIds.length ||
    !Number.isSafeInteger(start) ||
    start <= 0 ||
    !Number.isInteger(timerMinutes) ||
    timerMinutes < 0 ||
    timerMinutes > 180 ||
    !answers ||
    typeof answers !== "object" ||
    Array.isArray(answers) ||
    Object.entries(answers).some(
      ([q, a]) =>
        !questionIds.includes(q) || !Number.isInteger(a) || a < 0 || a > 3,
    ) ||
    !Array.isArray(guesses) ||
    guesses.some((q) => !questionIds.includes(q)) ||
    (value.assisted!==undefined && (!Array.isArray(value.assisted)||value.assisted.some(q=>!questionIds.includes(q))))
  )
    throw new TypeError("Invalid practice draft.");
  return {
    ...(value.reflections !== undefined ? {reflections: readReflections(value.reflections,questionIds)} : {}),
    id,
    ...(kind === "diagnostic" ? { kind } : {}),
    section,
    category,
    difficulty,
    ...(typeof skill === "string" ? { skill: skill.slice(0, 100) } : {}),
    freshOnly: freshOnly === true,
    questionIds,
    answers,
    guesses: [...new Set(guesses)],
    ...(value.assisted ? {assisted:[...new Set(value.assisted)]}:{}),
    index,
    start,
    timerMinutes,
  };
}
