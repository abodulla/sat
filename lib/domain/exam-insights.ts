import type { MockExamResult } from "./exam-types.ts";
import type { ReviewItem, Section } from "./types.ts";

export type ExamReviewFilter = "all" | "needs-review" | "incorrect" | "unanswered" | "guessed";

/** Keep question state consistent between the focus report and review screen. */
export function isUnansweredExamReview(item: Pick<ReviewItem,"answerType"|"numericResponse"|"selected">):boolean {
  return item.answerType==="numeric"
    ? !item.numericResponse?.trim()
    : item.selected<0;
}

/** Preserve original module question numbers when a review filter is applied. */
export function filteredExamReview(
  review:readonly ReviewItem[],
  filter:ExamReviewFilter,
):Array<{question:ReviewItem;index:number}> {
  return review.flatMap((question,index)=>
    filter==="all" ||
    (filter==="needs-review" && !question.isCorrect) ||
    (filter==="incorrect" && !question.isCorrect && !isUnansweredExamReview(question)) ||
    (filter==="guessed" && question.guessed === true) ||
    (filter==="unanswered" && isUnansweredExamReview(question))
      ? [{question,index}]:[]);
}

export interface ExamSkillInsight {
  section: Section;
  category: string;
  correct: number;
  total: number;
  accuracy: number;
}

export interface ExamFocusReport {
  skills: ExamSkillInsight[];
  practiceNext: ExamSkillInsight[];
  numericMath: { correct: number; total: number };
  unanswered: number;
}

/** Per-attempt, observed question accuracy only. Never predicts a scaled SAT score. */
export function examFocusReport(result: Pick<MockExamResult, "modules">): ExamFocusReport {
  const groups = new Map<string, ExamSkillInsight>();
  let numericCorrect = 0;
  let numericTotal = 0;
  let unanswered = 0;
  for (const module of result.modules) {
    for (const item of module.review) {
      const key = item.section + ":" + item.category;
      let group = groups.get(key);
      if (!group) {
        group = {
          section: item.section,
          category: item.category,
          correct: 0, total: 0, accuracy: 0,
        };
        groups.set(key, group);
      }
      group.total++;
      if (item.isCorrect) group.correct++;
      if (item.answerType === "numeric") {
        numericTotal++;
        if (item.isCorrect) numericCorrect++;
      }
      if (isUnansweredExamReview(item)) unanswered++;
    }
  }
  const skills = [...groups.values()]
    .map(item => ({ ...item, accuracy: item.total ? item.correct / item.total : 0 }))
    .sort((a,b) => a.section.localeCompare(b.section) || a.category.localeCompare(b.category));
  const practiceNext = skills
    .filter(item => item.total >= 2 && item.correct < item.total)
    .sort((a,b) => a.accuracy - b.accuracy || b.total - a.total || a.category.localeCompare(b.category))
    .slice(0,4);
  return {
    skills,
    practiceNext,
    numericMath: { correct: numericCorrect, total: numericTotal },
    unanswered,
  };
}
