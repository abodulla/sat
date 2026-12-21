import type { Section } from "./types.ts";
import { SAT_FULL_EXAM_DOMAIN_TARGETS } from "./sat-domain-blueprint.ts";

export type ExamName = "sat";

export interface ExamBlueprint {
  id: ExamName;
  title: string;
  description: string;
  adaptive: boolean;
  sourceUrl: string;
  domainTargets?: typeof SAT_FULL_EXAM_DOMAIN_TARGETS;
  modules: readonly {
    title: string;
    section: Section;
    questions: number;
    minutes: number;
    multipleChoiceQuestions?: number;
    numericQuestions?: number;
  }[];
}

export const EXAM_BLUEPRINTS: readonly ExamBlueprint[] = [
  {
    id: "sat",
    title: "Digital SAT",
    adaptive: true,
    description:
      "The official SAT has adaptive second modules and includes Math student-produced responses. SAT Studio provides independently written SAT-style practice with adaptive-difficulty second modules and Math numeric responses. It does not reproduce College Board adaptive routing or offer calibrated official SAT scores.",
    sourceUrl: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
    domainTargets: SAT_FULL_EXAM_DOMAIN_TARGETS,
    modules: [
      {
        title: "Reading & Writing 1",
        section: "rw",
        questions: 27,
        minutes: 32,
        multipleChoiceQuestions: 27,
        numericQuestions: 0,
      },
      {
        title: "Reading & Writing 2",
        section: "rw",
        questions: 27,
        minutes: 32,
        multipleChoiceQuestions: 27,
        numericQuestions: 0,
      },
      {
        title: "Math 1",
        section: "math",
        questions: 22,
        minutes: 35,
        multipleChoiceQuestions: 16,
        numericQuestions: 6,
      },
      {
        title: "Math 2",
        section: "math",
        questions: 22,
        minutes: 35,
        multipleChoiceQuestions: 16,
        numericQuestions: 6,
      },
    ],
  },
];

export interface ExamQuestionCoverage {
  available: { rw: number; math: number };
  required: { rw: number; math: number };
  shortage: { rw: number; math: number };
  availableMathTypes: { multipleChoice: number; numeric: number };
  requiredMathTypes: { multipleChoice: number; numeric: number };
  shortageMathTypes: { multipleChoice: number; numeric: number };
  questionCountReady: boolean;
  totalQuestions: number;
  totalMinutes: number;
}

/** Counts Math multiple-choice and numeric-entry banks separately.
 * A full exam is not ready merely because one Math item type is plentiful.
 */
export function examQuestionCoverage(
  blueprint: ExamBlueprint,
  bank: readonly { id: string; section: Section }[],
  numericMathBank: readonly { id: string }[] = [],
): ExamQuestionCoverage {
  const availableMathMultipleChoice = new Set(
    bank.filter((question) => question.section === "math").map((question) => question.id),
  ).size;
  const availableMathNumeric = new Set(numericMathBank.map((question) => question.id)).size;
  const available = {
    rw: new Set(bank.filter((question) => question.section === "rw").map((question) => question.id)).size,
    math: availableMathMultipleChoice + availableMathNumeric,
  };
  const required = { rw: 0, math: 0 };
  const requiredMathTypes = { multipleChoice: 0, numeric: 0 };

  for (const module of blueprint.modules) {
    required[module.section] += module.questions;
    if (module.section === "math") {
      requiredMathTypes.multipleChoice += module.multipleChoiceQuestions ??
        (module.questions - (module.numericQuestions ?? 0));
      requiredMathTypes.numeric += module.numericQuestions ?? 0;
    }
  }

  const availableMathTypes = {
    multipleChoice: availableMathMultipleChoice,
    numeric: availableMathNumeric,
  };
  const shortageMathTypes = {
    multipleChoice: Math.max(0, requiredMathTypes.multipleChoice - availableMathTypes.multipleChoice),
    numeric: Math.max(0, requiredMathTypes.numeric - availableMathTypes.numeric),
  };
  const shortage = {
    rw: Math.max(0, required.rw - available.rw),
    math: shortageMathTypes.multipleChoice + shortageMathTypes.numeric,
  };

  return {
    available,
    required,
    shortage,
    availableMathTypes,
    requiredMathTypes,
    shortageMathTypes,
    questionCountReady:
      shortage.rw === 0 &&
      shortageMathTypes.multipleChoice === 0 &&
      shortageMathTypes.numeric === 0,
    totalQuestions: blueprint.modules.reduce((sum, module) => sum + module.questions, 0),
    totalMinutes: blueprint.modules.reduce((sum, module) => sum + module.minutes, 0),
  };
}
