import type { Question } from "./types.ts";
import { RW_CATEGORIES, MATH_CATEGORIES } from "./types.ts";
import type { PublicQuestion } from "../questions.ts";
function safeQuestion(q: Question): PublicQuestion {
  const { correct: _correct, explanation: _explanation, ...visible } = q;
  return visible;
}

const VALID_CATEGORIES: readonly string[] = [...RW_CATEGORIES, ...MATH_CATEGORIES];
export const COACH_QUESTION_COUNT = 3;
export const COACH_SESSION_SECONDS = 1800;

export type CoachAttempt = {
  id: string;
  selected: number;
  isCorrect: boolean;
};
export type CoachSession = {
  id: string;
  category: string;
  currentId: string | null;
  excludedIds: string[];
  usedIds: string[];
  attempts: CoachAttempt[];
  expiresAt: number;
};
export type CoachFeedback = {
  isCorrect: boolean;
  selectedIndex: number;
  correctIndex: number;
  correctOption: string;
  explanation: string;
  questionId: string;
};
export type CoachAnswerResult = {
  session: CoachSession;
  feedback: CoachFeedback;
  nextQuestion: PublicQuestion | null;
  completed: boolean;
  correctCount: number;
};

export function validateCoachCategory(value: unknown): string {
  if (typeof value !== "string" || !VALID_CATEGORIES.includes(value))
    throw Error("Choose an available SAT Studio skill.");
  return value;
}

function level(value: string) {
  const difficulty = value.toLowerCase();
  return difficulty === "hard" ? 3 : difficulty === "easy" ? 1 : 2;
}

/** Choose from original questions only. Never return a key or explanation. */
export function chooseCoachQuestion(
  bank: readonly Question[],
  category: string,
  excluded: ReadonlySet<string>,
  desired: "foundation" | "standard" | "challenge",
): PublicQuestion | null {
  const target = desired === "foundation" ? 1 : desired === "challenge" ? 3 : 2;
  const available = bank.filter(q =>
    !q.retired && q.category === category && !excluded.has(q.id) &&
    q.options.length >= 2 && Number.isInteger(q.correct) &&
    q.correct >= 0 && q.correct < q.options.length);
  available.sort((a,b) =>
    Math.abs(level(a.difficulty) - target) - Math.abs(level(b.difficulty) - target) ||
    a.id.localeCompare(b.id));
  return available[0] ? safeQuestion(available[0]) : null;
}

export function beginCoachSession(
  id: string,
  categoryValue: unknown,
  bank: readonly Question[],
  previouslySeen: readonly string[],
  now = Date.now(),
): { session: CoachSession; question: PublicQuestion } {
  const category = validateCoachCategory(categoryValue);
  if (!/^[a-f0-9-]{36}$/i.test(id))
    throw Error("Invalid coaching session.");
  const excluded = [...new Set(previouslySeen)].slice(0, 25);
  const enough = bank.filter(q => !q.retired && q.category === category &&
    !excluded.includes(q.id) && q.options.length >= 2).length;
  if (enough < COACH_QUESTION_COUNT)
    throw Error("Not enough fresh original questions are available for this skill.");
  const question = chooseCoachQuestion(bank,category,new Set(excluded),"standard");
  if (!question) throw Error("No original coaching question is available.");
  return {
    session: {
      id,category,currentId:question.id,excludedIds:excluded,
      usedIds:[],attempts:[],expiresAt:now + COACH_SESSION_SECONDS * 1000,
    },
    question,
  };
}

/** Server-authoritative grading. Does not save marks or modify workspace. */
export function answerCoachQuestion(
  previous: CoachSession,
  selected: unknown,
  bank: readonly Question[],
  now = Date.now(),
): CoachAnswerResult {
  if (previous.expiresAt <= now)
    throw Error("This coaching session expired. Start another lesson.");
  if (!previous.currentId || previous.attempts.length >= COACH_QUESTION_COUNT)
    throw Error("This coaching session is already completed.");
  const question = bank.find(item =>
    item.id === previous.currentId && item.category === previous.category);
  if (!question) throw Error("This original question is no longer available.");
  if (!Number.isInteger(selected) || Number(selected) < 0 ||
      Number(selected) >= question.options.length)
    throw Error("Choose one of the available answers.");
  if (previous.usedIds.includes(question.id))
    throw Error("This question has already been submitted.");
  const correct = selected === question.correct;
  const attempts:CoachAttempt[] = [
    ...previous.attempts,
    {id:question.id,selected:Number(selected),isCorrect:correct},
  ];
  const usedIds=[...previous.usedIds,question.id];
  const done=attempts.length >= COACH_QUESTION_COUNT;
  const next=done ? null : chooseCoachQuestion(bank, previous.category,
    new Set([...previous.excludedIds,...usedIds]),
    correct ? "challenge" : "foundation");
  if (!done && !next)
    throw Error("No new original questions remain for this coaching session.");
  return {
    session:{
      ...previous,currentId:next?.id??null,
      usedIds,attempts,
    },
    feedback:{
      isCorrect:correct,selectedIndex:Number(selected),
      correctIndex:question.correct,
      correctOption:question.options[question.correct],
      explanation:question.explanation,questionId:question.id,
    },
    nextQuestion:next,
    completed:done,
    correctCount:attempts.filter(item=>item.isCorrect).length,
  };
}
