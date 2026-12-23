import { firstExposureTimes } from "./learning-evidence.ts";
import { isAssisted } from "./practice-reflection.ts";
import type { Data, Question } from "./types.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { proposeAgentPractice, type AgentPracticeProposal } from "./agent-practice.ts";

/** Last completed coaching activity, not an official grade or progress record. */
export type CoachFollowupRecord = {
  category: string;
  completedAt: string;
  lessonCorrect: number;
  lessonTotal: 3;
  coachedQuestionIds: string[];
};
export type CoachFollowupReport = {
  skill?: string;
  category: string;
  completedAt: string;
  coaching: { correct: number; total: 3; countsForMastery: false };
  independentPractice: {
    sessions: number;
    freshQuestions: number;
    freshCorrect: number;
    freshMistakes: number;
  };
  recovery: {
    status: "needs-retry" | "building" | "verified";
    distinctCorrect: number;
    required: number;
    evidence: "saved-practice-history";
  } | null;
  nextStep: string;
  practiceProposal: AgentPracticeProposal | null;
  evidenceNote: string;
};

/**
 * Reconcile learner-saved practice against the immutable original question bank,
 * not the user-editable review.isCorrect flag. The history can still be edited
 * by its owner, so it is formative evidence rather than an exam certification.
 */
export function coachFollowupReport(
  previous: CoachFollowupRecord,
  data: Pick<Data,"practices"> & Data,
  bank: readonly Question[],
): CoachFollowupReport {
  const finished = Date.parse(previous.completedAt);
  if (!Number.isFinite(finished)) throw Error("Invalid lesson completion time.");
  const coached = new Set(previous.coachedQuestionIds);
  const topics = bank.filter(q => q.category === previous.category);
  const skills = new Set(topics.filter(q => coached.has(q.id) && q.skill).map(q => q.skill));
  const [skill] = skills.size === 1 ? skills : [];
  const lookup = new Map(topics.filter(q => !skills.size || skills.has(q.skill)).map(q=>[q.id,q]));
  const seenBefore = new Set<string>(coached);
  const seenAt = firstExposureTimes(data);
  const after: typeof data.practices = [];
  for (const practice of data.practices) {
    const when = Date.parse(practice.date);
    if (!Number.isFinite(when)) continue;
    if (when <= finished || practice.kind === "diagnostic") {
      for (const review of practice.review ?? [])
        if (lookup.has(review.id)) seenBefore.add(review.id);
    } else after.push(practice);
  }
  after.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
  const scored = new Set<string>();
  const sessions = new Set<string>();
  let freshCorrect = 0;
  let freshMistakes = 0;
  for (const practice of after) {
    for (const answer of practice.review ?? []) {
      const original = lookup.get(answer.id);
      if (!original || original.section!==answer.section ||
          original.category!==answer.category ||
          seenBefore.has(answer.id) || scored.has(answer.id) ||
          (seenAt.get(answer.id)??Infinity)<Date.parse(practice.date) ||
          !Number.isInteger(answer.selected) || answer.selected < -1 ||
          answer.selected >= original.options.length)
        continue;
      if (isAssisted(answer, practice.reflections?.[answer.id])) {
        seenBefore.add(answer.id);
        continue;
      }
      scored.add(answer.id);
      sessions.add(practice.id);
      if (answer.selected===original.correct && !answer.guessed && !answer.reviewRequested && !practice.reflections?.[answer.id]?.revisit) freshCorrect++;
      else freshMistakes++;
    }
  }
  const recovery = skill && masteryRecoveryCycles(data)
    .find(item=>item.skill===skill && item.category===previous.category);
  const suggested = proposeAgentPractice(data, bank, {category:previous.category, skill});
  const independent = {
    sessions:sessions.size,
    freshQuestions:scored.size,
    freshCorrect,
    freshMistakes,
  };
  const nextStep = scored.size===0
    ? "Your AI lesson is complete. Try a separate fresh Practice Lab session to check what you can do independently."
    : freshMistakes>0
      ? "Review the missed independent questions, then try new original questions in Practice Lab."
      : scored.size<5
        ? "Good progress. Answer more distinct, unseen original questions in Practice Lab before judging recovery."
        : "You have at least five distinct correct independent answers recorded after the lesson. Review your Practice Lab mastery status; coaching itself does not count.";
  return {
    category:previous.category, skill,
    completedAt:previous.completedAt,
    coaching:{
      correct:previous.lessonCorrect,
      total:previous.lessonTotal,
      countsForMastery:false,
    },
    independentPractice:independent,
    recovery:recovery ? {
      status:recovery.status,
      distinctCorrect:recovery.newCorrect,
      required:recovery.required,
      evidence:"saved-practice-history",
    } : null,
    nextStep,
    practiceProposal:suggested.proposedPractice,
    evidenceNote:"Only new original questions in saved, independently completed Practice Lab sessions after this lesson are counted above. Their stored answers are rechecked against the original bank. Workspace history is editable and is not official SAT certification.",
  };
}
