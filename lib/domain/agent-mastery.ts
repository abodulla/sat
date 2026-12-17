import type { Data, ReviewItem } from "./types.ts";
import {reviewSkill} from "./review-skill.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { AGENT_CATEGORIES } from "./study-agent.ts";
import { MISTAKE_REASONS } from "./mistakes.ts";

/** Uses only submitted practice and completed exams; excludes active exam state. */
function completedMisses(data: Pick<Data,"practices"|"mockExams">) {
  const misses: {date:string; review:ReviewItem}[] = [];
  for (const practice of data.practices) {
    for (const review of practice.review ?? [])
      if (review && (!review.isCorrect || review.guessed===true)) misses.push({date:practice.date,review});
  }
  for (const exam of (data.mockExams ?? [])) {
    for (const module of exam.modules)
      for (const review of module.review)
        if (review && (!review.isCorrect || review.guessed===true))
          misses.push({date:exam.completedAt,review});
  }
  return misses.sort((a,b)=>b.date.localeCompare(a.date));
}

export function agentReviewedMistake(
  data: Data,
  args: Record<string,unknown>,
) {
  const id=args.questionId;
  if (typeof id!=="string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(id))
    throw Error("Choose a valid previously reviewed question.");
  const found=completedMisses(data).find(item=>item.review.id===id);
  if (!found) return {
    found: false as const,
    note:"This question is not in your completed mistake reviews. The agent cannot see ungraded answers.",
  };
  const q=found.review;
  const ownCause=data.mistakeReasons?.[id];
  const cause=typeof ownCause==="string" &&
    MISTAKE_REASONS.some(known=>known===ownCause) && ownCause!=="unknown"
    ? ownCause : null;
  const cycle=masteryRecoveryCycles(data).find(item=>
    item.section===q.section && item.category===q.category && item.skill===reviewSkill(q));
  return {
    found: true as const,
    questionId:id,
    section:q.section,
    category:q.category,skill:reviewSkill(q),
    completedOn:found.date,
    question:q.prompt.slice(0,650),
    passage:q.passage?.slice(0,1100) ?? "",
    answerType:q.answerType ?? "choice",
    chosenAnswer:q.answerType==="numeric"
      ? (q.numericResponse?.slice(0,60) || "unanswered")
      : q.selected<0?"unanswered":(q.options[q.selected]??"").slice(0,280),
    correctAnswer:q.answerType==="numeric"
      ? (q.numericAnswer ?? "").slice(0,60)
      : (q.options[q.correct] ?? "").slice(0,280),
    originalExplanation:q.explanation.slice(0,900),
    learnerReflection:cause,
    diagnosticGuidance:cause
      ? "The learner selected this reflection. Verify it in conversation; it is not a clinical or AI diagnosis."
      : "The learner has not specified why they missed this. Ask one diagnostic question before attributing a misconception.",
    latestSkillRecovery:cycle
      ? {
          correctOnDistinctNewQuestions:cycle.newCorrect,
          required:cycle.required,
          status:cycle.status,
          note:"Internal practice verification, not official SAT mastery.",
        }
      : null,
  };
}

/** Provides concise, evidence-based mastery progress for selected skills. */
export function agentMasteryRecovery(
  data: Data,
  args: Record<string,unknown>,
) {
  const category=typeof args.category==="string" ? args.category : undefined;
  if (category!==undefined &&
      !AGENT_CATEGORIES.some(item=>item===category))
    throw Error("Unknown SAT practice category.");
  const cycles=masteryRecoveryCycles(data);
  const filtered=cycles.filter(item =>
    (!category || category==="General" || category===item.category) &&
    (args.skill===undefined || item.skill===args.skill));
  return {
    trackedSkills:filtered.slice(0,12).map(item=>({
      category:item.category,skill:item.skill,checkAfter:item.checkAfter,
      section:item.section,
      status:item.status,
      distinctCorrectSinceLastMistake:item.newCorrect,
      goal:item.required,
      latestMissedQuestionId:item.mistakenQuestionId,
    })),
    totalTracked:filtered.length,
    needsNewPractice:filtered.filter(item=>item.status!=="verified").length,
    methodology:"After a mistake or guess, answer five distinct new questions for the same skill correctly without assistance. Include an independent answer in a later session at least 48 hours after the first success. A later mistake resets that skill's progress. This is an educational rule, not official SAT scoring.",
    noEvidence:filtered.length===0
      ? "No qualifying completed practice review exists for this selection. Do not invent mastery results."
      : null,
  };
}

/** Patterns describe learner-reported reflections; never infer intentions. */
export function agentMistakeReflectionPatterns(data: Data, args: Record<string,unknown>) {
  const category=typeof args.category==="string" ? args.category : undefined;
  if (category && !AGENT_CATEGORIES.some(item=>item===category))
    throw Error("Unknown SAT practice category.");
  const misses=completedMisses(data).filter(item=>
    !category || category==="General" || item.review.category===category);
  const unique=new Map<string,ReviewItem>();
  for(const {review} of misses)
    if(!unique.has(review.id))unique.set(review.id,review);
  const grouped=new Map<string,{misses:number;reflections:Record<string,number>}>();
  for (const q of unique.values()) {
    const current=grouped.get(q.category)??{misses:0,reflections:{}};
    current.misses++;
    const tag=data.mistakeReasons?.[q.id];
    if (tag && tag!=="unknown" && MISTAKE_REASONS.some(reason=>reason===tag))
      current.reflections[tag]=(current.reflections[tag]??0)+1;
    grouped.set(q.category,current);
  }
  return {
    categories:[...grouped.entries()]
      .map(([name,summary])=>({category:name,...summary}))
      .sort((a,b)=>b.misses-a.misses||a.category.localeCompare(b.category))
      .slice(0,8),
    uniqueReviewedMistakes:unique.size,
    reminder:"Reflection tags are chosen by the learner, not AI-generated diagnoses. Ask what the learner was thinking before explaining a misconception.",
  };
}
