import { withMiniHolds } from "./active-mini-exams";
import "server-only";
import type { MiniExamFormat } from "../domain/exam-types";
import {
  activeQuestions,
  diagnosticQuestions,
  masteryQuestions,
} from "../questions";
import {
  examChoices,
  examNumeric,
  sectionChoices,
  sectionNumeric,
} from "./exam-bank";
import { planMiniExams } from "../domain/mini-exams";
import { getWorkspace } from "./workspaces";

const protectedIds = new Set(
  [
    ...examChoices,
    ...examNumeric,
    ...sectionChoices,
    ...sectionNumeric,
    ...diagnosticQuestions,
    ...masteryQuestions,
  ].map((q) => q.id),
);

async function plans(ownerId: string, holds: ReadonlySet<string>) {
  return planMiniExams(
    await getWorkspace(ownerId),
    activeQuestions,
    await withMiniHolds(ownerId, holds),
    protectedIds,
  );
}

export async function miniExamPreviews(
  ownerId: string,
  holds: ReadonlySet<string>,
) {
  return (await plans(ownerId, holds)).map((plan) => plan.preview);
}

export async function miniExamQuestions(
  ownerId: string,
  format: MiniExamFormat,
  holds: ReadonlySet<string>,
) {
  const plan = (await plans(ownerId, holds)).find(
    (p) => "mini-" + p.preview.section === format,
  );
  if (!plan)
    throw Error(
      "There are too few unused questions for your recent misses. Check your mini exams again after more practice.",
    );
  const ids = plan.preview.skills.flatMap(({ skill, count }) => {
    const pool = plan.available.get(skill)!;
    return Array.from(
      { length: count },
      () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0],
    );
  });
  return [ids];
}
