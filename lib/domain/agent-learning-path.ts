import { firstExposureTimes, type StudyHistory } from "./learning-evidence.ts";
import { isAssisted } from "./practice-reflection.ts";
import type { Question, Section } from "./types.ts";
import { RW_CATEGORIES, MATH_CATEGORIES } from "./types.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { freshPracticeCount, validateAgentPracticeProposal, type AgentPracticeProposal } from "./agent-practice.ts";

const CATEGORIES: readonly string[] = [...RW_CATEGORIES, ...MATH_CATEGORIES];

export type LearningStage =
  | "review-mistake" | "build-confidence" | "check-recovery"
  | "explore" | "maintain";

export interface LearningPathStep {
  skill?: string;
  category: string;
  section: Section;
  stage: LearningStage;
  rank: number;
  evidence: {
    distinctAttempted: number;
    distinctCorrect: number;
    distinctWrong: number;
    observedAccuracy: number | null;
    newCorrectSinceLastMiss: number;
    targetNewCorrect: 5;
    lastMissDate: string | null;
  };
  explanation: string;
  action: string;
  freshAvailable: number;
  practice: AgentPracticeProposal | null;
}

export interface AdaptiveLearningPath {
  basedOn: "original-questions-in-saved-practice";
  needsBaseline: boolean;
  steps: LearningPathStep[];
  explanation: string;
}

type Stat = {
  skill?:string; category?:string;
  distinctAttempted: number;
  distinctCorrect: number;
  distinctWrong: number;
  seen: Set<string>;
  recoverSeen: Set<string>;
  newCorrectSinceLastMiss: number;
  lastMissDate: string | null;
};

function stageFor(stat: Stat): LearningStage {
  if (stat.lastMissDate && stat.newCorrectSinceLastMiss >= 5)
    return "check-recovery";
  if (stat.lastMissDate)
    return "review-mistake";
  if (stat.distinctAttempted < 3)
    return "explore";
  if (stat.distinctCorrect / stat.distinctAttempted < 0.8)
    return "build-confidence";
  return "maintain";
}

/** A read-only plan recomputed from signed-in, saved Practice Lab work.
 * The original bank independently determines correctness; no model-generated
 * answers, coaching scores, ungraded exam state, or browser-submitted metrics.
 * A five-new-question recovery rule is formative, not official SAT scoring.
 */
export function buildAdaptiveLearningPath(
  data: StudyHistory,
  originalBank: readonly Question[],
  maxSteps = 4,
): AdaptiveLearningPath {
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 8)
    throw Error("Invalid learning path length.");

  const originals = new Map<string, Question>();
  for (const q of originalBank)
    if (CATEGORIES.includes(q.category) && !originals.has(q.id))
      originals.set(q.id,q);
  const availableCategories: ReadonlySet<string> = new Set(
    [...originals.values()].filter(q=>!q.retired).map(q=>q.category),
  );

  const seenAt = firstExposureTimes(data);
  const stats = new Map<string,Stat>();
  const sorted = [...data.practices]
    .filter(p=>Number.isFinite(Date.parse(p.date)))
    .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date) ||
      a.id.localeCompare(b.id));

  for (const practice of sorted) {
    for (const review of practice.review ?? []) {
      const original = originals.get(review.id);
      if (!original || original.category !== review.category ||
          original.section !== review.section ||
          !Number.isInteger(review.selected) ||
          review.selected < -1 || review.selected >= original.options.length)
        continue;
      const category=original.category;
      const key=original.skill??category;
      let stat=stats.get(key);
      if (!stat) {
        stat={
          distinctAttempted:0,distinctCorrect:0,distinctWrong:0,
          seen:new Set(),recoverSeen:new Set(),
          newCorrectSinceLastMiss:0,lastMissDate:null,
        };
        stats.set(key,{...stat,category,skill:original.skill});
        stat=stats.get(key)!;
      }
      const firstAttempt=!stat.seen.has(original.id);
      stat.seen.add(original.id);
      const correct=review.selected===original.correct;
      const reflection=practice.reflections?.[review.id];
      const assisted=isAssisted(review,reflection);
      const needsReview=review.guessed || review.reviewRequested || reflection?.revisit;
      const exposed=(seenAt.get(original.id)??Infinity)<Date.parse(practice.date);

      // Deduplicate the original question for independent skill accuracy.
      if (firstAttempt) {
        stat.distinctAttempted++;
        if (correct && !needsReview && !assisted && !exposed)stat.distinctCorrect++;
        else stat.distinctWrong++;
      }
      // A new mistake resets recovery even when the question was attempted
      // before; repeating a correct answer can never grow recovery.
      if (!correct || needsReview) {
        stat.lastMissDate=practice.date;
        stat.newCorrectSinceLastMiss=0;
        stat.recoverSeen.clear();
      } else if (!assisted && !exposed && practice.kind!=="diagnostic" && stat.lastMissDate &&
          Date.parse(practice.date)>Date.parse(stat.lastMissDate) && firstAttempt &&
          !stat.recoverSeen.has(original.id)) {
        stat.recoverSeen.add(original.id);
        stat.newCorrectSinceLastMiss++;
      }
    }
  }

  const cycles = masteryRecoveryCycles(data);
  const makeStep=(category:string,stat:Stat):LearningPathStep=>{
    const section:Section =
      (RW_CATEGORIES as readonly string[]).includes(category)?"rw":"math";
    const stage=stageFor(stat);
    const excluded=new Set(seenAt.keys());
    const cycle = stat.skill ? cycles.find(c => c.skill === stat.skill) : undefined;
    const freshAvailable = freshPracticeCount([...originals.values()],category,section,stat.skill,excluded,cycle);
    const rationale=stage==="review-mistake"
      ? "A previously missed original question is recorded. Review the explanation and rebuild with independent questions."
      :stage==="check-recovery"
        ? "At least five distinct fresh correct answers followed your last recorded mistake. Check with more independent practice."
        :stage==="build-confidence"
          ? "Your recorded accuracy suggests more practice on this topic may help."
          :stage==="explore"
            ? "There is limited recorded evidence for this topic; a short practice set can establish a baseline."
            : "Your recorded results are strong. Use varied practice to maintain the skill.";
    const practice=freshAvailable>=5
      ?validateAgentPracticeProposal({
        category,skill:stat.skill,section,count:5,difficulty:"all",freshOnly:true,
        freshAvailable,rationale,
      }):null;
    const action=practice
      ?(stage==="review-mistake"
        ?"Review a saved mistake, then open five recently unseen original questions."
        :stage==="check-recovery"
          ?"Check recovery with another independent five-question set."
          :"Complete five recently unseen original questions and reassess.")
      :cycle?.status === "building"
        ? "Open Mistake-to-Mastery to continue. The independent check opens 48 hours after the first correct answer."
      :"Fewer than five recently unseen questions remain in this topic. Review existing explanations or try another topic.";
    const explanation=stat.distinctAttempted===0
      ? "No submitted original Practice Lab questions are recorded for this topic; this is an exploratory recommendation, not an identified weakness."
      :rationale;
    return {
      category,skill:stat.skill,section,stage,rank:0,
      evidence:{
        distinctAttempted:stat.distinctAttempted,
        distinctCorrect:stat.distinctCorrect,
        distinctWrong:stat.distinctWrong,
        observedAccuracy:stat.distinctAttempted
          ?Math.round(100*stat.distinctCorrect/stat.distinctAttempted):null,
        newCorrectSinceLastMiss:stat.newCorrectSinceLastMiss,
        targetNewCorrect:5,
        lastMissDate:stat.lastMissDate,
      },
      explanation,action,freshAvailable,practice,
    };
  };

  const rank=(stage:LearningStage):number=>
    stage==="review-mistake"?0:stage==="build-confidence"?1:
    stage==="explore"?2:stage==="check-recovery"?3:4;

  const relevant=[...stats.entries()].map(([category,stat])=>makeStep(stat.category??category,stat))
    .sort((a,b)=>rank(a.stage)-rank(b.stage) ||
      (a.evidence.observedAccuracy??100)-(b.evidence.observedAccuracy??100) ||
      b.evidence.distinctWrong-a.evidence.distinctWrong ||
      a.category.localeCompare(b.category));
  let steps=relevant.slice(0,maxSteps);
  if (steps.length && steps.length < maxSteps) {
    // Preserve every observed priority, then offer clearly labelled baseline
    // exploration for untested skills. Prefer the other SAT section first so
    // one-topic learners never receive a misleading single-section path.
    const explored=new Set(relevant.map(step=>step.category));
    const firstSection=steps[0].section;
    const choices=CATEGORIES.filter(category=>
      !explored.has(category) && availableCategories.has(category))
      .sort((a,b)=>{
        const section=(category:string)=>
          (RW_CATEGORIES as readonly string[]).includes(category)?"rw":"math";
        return Number(section(a)===firstSection)-
          Number(section(b)===firstSection);
      });
    for (const category of choices.slice(0,maxSteps-steps.length)) {
      steps.push(makeStep(category,{
        distinctAttempted:0,distinctCorrect:0,distinctWrong:0,
        seen:new Set(),recoverSeen:new Set(),
        newCorrectSinceLastMiss:0,lastMissDate:null,
      }));
    }
  }
  if (!steps.length) {
    // Without saved evidence, provide labelled exploration, not a fabricated
    // "weakest topic". Include R&W and Math for a balanced starter route.
    const preferred=["Craft & Structure","Algebra"];
    const exploratory=[
      ...preferred.filter(category=>availableCategories.has(category)),
      ...CATEGORIES.filter(category=>
        availableCategories.has(category) && !preferred.includes(category)),
    ];
    steps=exploratory.slice(0,Math.min(maxSteps,2)).map(category=>makeStep(category,{
      distinctAttempted:0,distinctCorrect:0,distinctWrong:0,
      seen:new Set(),recoverSeen:new Set(),
      newCorrectSinceLastMiss:0,lastMissDate:null,
    }));
  }
  return {
    basedOn:"original-questions-in-saved-practice",
    needsBaseline:stats.size===0,
    steps:steps.map((step,i)=>({...step,rank:i+1})),
    explanation:originals.size===0
      ?"No original Practice Lab questions are currently available for an adaptive learning path."
      :stats.size===0
        ?"No independently graded original practice is saved yet. These starting topics are exploratory, not identified weaknesses."
      :"This route is recomputed from recorded Practice Lab answers and the original question key. Coaching scores and unsubmitted exams do not count. Recorded learner history is editable; this is educational guidance, not a calibrated SAT prediction.",
  };
}
