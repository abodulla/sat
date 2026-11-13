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
  options: [string, string, string, string];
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
  const rawTags = Array.isArray(input.tags) ? input.tags : [];
  const tags = [...new Set(rawTags.slice(0, 8).map(t => bounded(t, 35)).filter(Boolean))];
  if (exam !== "sat")
    throw Error("SAT Studio currently accepts only SAT questions.");
  if (section !== "rw" && section !== "math")
    throw Error("Select an available English or Math section.");
  if (!["Easy", "Medium", "Hard"].includes(String(difficulty)))
    throw Error("Select a valid difficulty.");
  if (prompt.length < 8 || category.length < 2 || explanation.length < 8 ||
      options.length !== 4 || options.some(o => o.length === 0) ||
      !Number.isInteger(correct) || Number(correct) < 0 || Number(correct) > 3)
    throw Error("A question needs a prompt, category, four answers, correct choice, and explanation.");
  if (rights !== "original" && rights !== "authorized")
    throw Error("Confirm the question is original or licensed for use.");
  const choices=options.map(option=>option.normalize("NFKC").replace(/\s+/g," ").toLowerCase());
  if(new Set(choices).size!==4)
    throw Error("All four answer options must be different.");
  return {
    exam, section, category, difficulty: difficulty as TeacherQuestionDraft["difficulty"],
    passage, prompt, options: options as TeacherQuestionDraft["options"],
    correct: correct as number, explanation, tags, rights,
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
    prompt: question.prompt, options: [...question.options],
    correct: question.correct, explanation: question.explanation,
  };
}
