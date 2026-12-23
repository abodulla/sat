import { firstExposureTimes } from "./learning-evidence.ts";
import {SAT_SKILLS} from "./sat-skills.ts";
import type { Data, Question } from "./types.ts";
import { MATH_CATEGORIES, RW_CATEGORIES } from "./types.ts";
import { masteryRecoveryCycles, recoveryPool, type MasteryRecovery } from "./mastery-cycle.ts";
import { agentProgressSnapshot } from "./study-agent.ts";

const CATEGORIES: readonly string[] = [...RW_CATEGORIES, ...MATH_CATEGORIES];
const QUESTION_ID = /^[A-Za-z0-9_-]{1,100}$/;

export type AgentPracticeProposal = {
  category: string;
  skill?: string;
  section: "rw" | "math";
  count: 5;
  difficulty: "all";
  freshOnly: true;
  freshAvailable: number;
  rationale: string;
};

/** Keep the request within the practice API limits. The server checks full history. */
export function recentPracticeExclusions(
  data: Pick<Data, "practices">,
  category: string,
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const practice of data.practices) {
    for (const review of practice.review ?? []) {
      if ((category === "all" || review.category === category) &&
          QUESTION_ID.test(review.id) && !seen.has(review.id)) {
        ids.push(review.id);
        seen.add(review.id);
        if (ids.length >= 300 || ids.join(",").length >= 5800) return ids;
      }
    }
  }
  return ids;
}

export function validateAgentPracticeProposal(value: unknown): AgentPracticeProposal {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Invalid practice proposal.");
  const p = value as Record<string, unknown>;
  if (typeof p.category !== "string" || !CATEGORIES.includes(p.category))
    throw Error("Choose an available SAT practice topic.");
  const section = (RW_CATEGORIES as readonly string[]).includes(p.category) ? "rw" : "math";
  if (p.section !== section || p.count !== 5 || p.difficulty !== "all" ||
      p.freshOnly !== true || typeof p.freshAvailable !== "number" ||
      !Number.isInteger(p.freshAvailable) || p.freshAvailable < 5 ||
      typeof p.rationale !== "string" || p.rationale.length > 300 ||
      !p.rationale.trim())
    throw Error("Invalid practice proposal details.");
  return {
    ...(SAT_SKILLS.some(s=>s.id===p.skill&&s.domain===p.category)?{skill:String(p.skill)}:{}),
    category: p.category, section, count: 5, difficulty: "all",
    freshOnly: true, freshAvailable: p.freshAvailable,
    rationale: p.rationale,
  };
}

export function freshPracticeCount(
  bank: readonly Pick<Question, "id" | "category" | "section" | "retired" | "skill">[],
  category: string, section: string, skill: string | undefined,
  excluded: Set<string>, cycle?: MasteryRecovery,
) {
  const recovering = cycle?.skill && cycle.status !== "verified";
  const pool = recovering ? recoveryPool(bank, cycle) : bank.filter(q => !q.id.startsWith("mastery-"));
  const available = pool.filter(q => !q.retired && (!skill || q.skill === skill) &&
    q.section === section && q.category === category && QUESTION_ID.test(q.id) && !excluded.has(q.id)).length;
  return recovering ? Math.min(available, Math.max(1, cycle.required - cycle.newCorrect)) : available;
}

/** Only actual local question bank metadata and the signed-in learner's history
 * can authorize a proposed guided session. Never returns hidden answer keys. */
export function proposeAgentPractice(
  data: Data,
  originalBank: readonly Pick<Question, "id" | "category" | "section" | "retired" | "skill">[],
  args: Record<string, unknown>,
): { proposedPractice: AgentPracticeProposal | null; reason: string } {
  const selected = SAT_SKILLS.find(s => s.id === args.skill);
  if (args.skill !== undefined && (!selected || (args.category && selected.domain !== args.category)))
    throw Error("Choose a matching SAT skill and topic.");
  const requested = args.category ?? selected?.domain;
  if (requested !== undefined && (typeof requested !== "string" ||
      !CATEGORIES.includes(requested)))
    throw Error("Choose a valid SAT topic.");

  const targetCategories = typeof requested === "string" ? [requested] : [
    ...masteryRecoveryCycles(data)
      .filter(item => item.status !== "verified").map(item => item.category),
    ...agentProgressSnapshot(data).skillAccuracy
      .filter(item => item.total >= 2 && item.accuracy < 85)
      .map(item => item.category),
  ].filter((category, index, values) =>
    CATEGORIES.includes(category) && values.indexOf(category) === index);

  if (!targetCategories.length) return {
    proposedPractice: null,
    reason: "No specific weak skill has been recorded yet. The learner can first complete a short original practice session.",
  };

  const excluded = new Set(firstExposureTimes(data).keys());
  for (const category of targetCategories) {
    const section: "rw" | "math" =
      (RW_CATEGORIES as readonly string[]).includes(category) ? "rw" : "math";
    const cycle=masteryRecoveryCycles(data).find(item=>item.category===category && item.status!=="verified" && (!args.skill||item.skill===args.skill));
    const skill=cycle?.skill??SAT_SKILLS.find(s=>s.id===args.skill&&s.domain===category)?.id;
    const freshAvailable = freshPracticeCount(originalBank,category,section,skill,excluded,cycle);
    if (freshAvailable < 5) continue;

    const rationale = cycle?.status === "needs-retry"
      ? "This skill has a recorded mistake and needs fresh independent practice."
      : cycle?.status === "building"
        ? "You have made progress since the latest mistake. Practice on five distinct new questions."
        : "Your recorded practice accuracy suggests a targeted review may help.";
    return {
      proposedPractice: validateAgentPracticeProposal({
        category, skill, section, count:5, difficulty:"all", freshOnly:true,
        freshAvailable, rationale,
      }),
      reason:"A five-question guided setup is ready for review. No practice has started.",
    };
  }
  return {
    proposedPractice:null,
    reason:"The selected skill has fewer than five recently unseen original questions available. Choose another skill or use ordinary practice; do not claim mastery based on repeated answers.",
  };
}
