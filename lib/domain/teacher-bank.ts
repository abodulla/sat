import { distinctQuestionChoices } from "./classroom-question-selection.ts";
import { parseMathResponse } from "./math-number.ts";
import { satSkills, type SatSkill } from "./sat-skills.ts";

/** Store coordinates, never markup or third-party image URLs. */
export type QuestionDiagram = { points: [number, number][]; alt: string };
export function validateDiagram(value: unknown): QuestionDiagram {
  if (!isObject(value) || !Array.isArray(value.points) ||
      value.points.length < 2 || value.points.length > 32 ||
      value.points.some(point => !Array.isArray(point) || point.length !== 2 ||
        point.some(n => !Number.isInteger(n) || n < 0 || n > 100)) ||
      new Set(value.points.map(point => point.join(","))).size < 2 ||
      bounded(value.alt, 280).length < 5)
    throw Error("Give the diagram a description and 2–32 points with whole coordinates from 0 to 100.");
  return { points: value.points.map(([x,y]) => [x,y]), alt: bounded(value.alt, 280) };
}
/** Reusable instructor-owned original/appropriately licensed practice questions. */
/** Historical records may still carry retired exam identifiers; new questions are SAT-only. */
export type ExamKey = "sat" | "est-i" | "act";
export type TeacherQuestionStatus = "draft" | "published" | "archived";
export type TeacherQuestionDraft = {
  exam: ExamKey;
  section: "rw" | "math";
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  passage: string;
  prompt: string;
  options: string[];
  answerType?: "numeric";
  numericAnswer?: string;
  diagram?: QuestionDiagram;
  source?: string;
  collection?: string;
  skill?: SatSkill;
  correct: number;
  explanation: string;
  tags: string[];
  status: "draft" | "published";
  rights: "original" | "authorized";
};
export type TeacherQuestion = Omit<TeacherQuestionDraft, "status"> & {
  id: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  status: TeacherQuestionStatus;
};
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function bounded(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
export function validateTeacherQuestion(input: unknown): TeacherQuestionDraft {
  if (!isObject(input)) throw Error("Provide question details.");
  const exam = input.exam;
  const section = input.section;
  const difficulty = input.difficulty;
  const rights = input.rights;
  const prompt = bounded(input.prompt, 1800);
  const passage = bounded(input.passage, 2500);
  const explanation = bounded(input.explanation, 1800);
  const category = bounded(input.category, 90);
  const options = Array.isArray(input.options) ? input.options.map(o => bounded(o, 500)) : [];
  const correct = input.correct;
  const numeric = input.answerType === "numeric";
  const source = bounded(input.source, 240);
  const collection = bounded(input.collection, 80);
  const numericAnswer = typeof input.numericAnswer === "string" ? input.numericAnswer.trim() : "";
  const diagram = input.diagram === undefined ? undefined : validateDiagram(input.diagram);
  const rawTags = Array.isArray(input.tags) ? input.tags : [];
  const tags = [...new Set(rawTags.slice(0, 8).map(t => bounded(t, 35)).filter(Boolean))];
  if (exam !== "sat")
    throw Error("SAT Studio currently accepts only SAT questions.");
  if (section !== "rw" && section !== "math")
    throw Error("Select an available English or Math section.");
  if (typeof difficulty !== "string" || !["Easy", "Medium", "Hard"].includes(difficulty))
    throw Error("Select a valid difficulty.");
  const skills = satSkills(section, category);
  const skill = skills.find(item => item.id === input.skill)?.id;
  if (!skills.length || (input.skill && !skill) || (numeric && !skill))
    throw Error("Choose a matching SAT topic and skill.");
  if (input.answerType !== undefined && !numeric)
    throw Error("Choose a valid answer type.");
  if (numeric && (section !== "math" || parseMathResponse(numericAnswer) === null))
    throw Error("Numeric questions require a Math answer as an integer, decimal or fraction up to ±1,000,000.");
  if (prompt.length < 8 || explanation.length < 8)
    throw Error("Write a complete question prompt and explanation.");
  if (!numeric && (options.length !== 4 || options.some(o => o.length === 0) ||
      !Number.isInteger(correct) || Number(correct) < 0 || Number(correct) > 3))
    throw Error("A question needs a prompt, category, four answers, correct choice, and explanation.");
  if (rights !== "original" && rights !== "authorized")
    throw Error("Confirm the question is original or licensed for use.");
  if (rights === "authorized" && !source)
    throw Error("Identify the source of this licensed question.");
  if(!numeric && !distinctQuestionChoices(options))
    throw Error("All four answer options must be different.");
  return {
    exam, section, category, difficulty: difficulty as TeacherQuestionDraft["difficulty"],
    passage, prompt, explanation, tags, rights,
    ...(numeric ? {answerType: "numeric", numericAnswer, options: [], correct: -1} :
      {options, correct: correct as number}),
    ...(diagram && {diagram}), ...(skill && {skill}), ...(collection && {collection}),
    source: source || "Original instructor work",
    status: input.status === "published" ? "published" : "draft",
  };
}
export const MAX_TEACHER_QUESTIONS = 150;

/** Assignment data is a copy; later bank edits must never change graded work. */
export function snapshotBankQuestion(question: TeacherQuestion) {
  if (question.status !== "published" || question.exam !== "sat")
    throw Error("Only published SAT questions can be assigned to SAT classrooms.");
  return {
    id: "teacher-" + question.id + "-v" + question.version,
    section: question.section, category: question.category,
    difficulty: question.difficulty, passage: question.passage,
    ...(question.skill && {skill: question.skill}),
    ...(question.answerType === "numeric" && {answerType: "numeric" as const, numericAnswer: question.numericAnswer}),
    ...(question.diagram && {diagram: structuredClone(question.diagram)}),
    prompt: question.prompt, options: [...question.options],
    correct: question.correct, explanation: question.explanation,
  };
}
