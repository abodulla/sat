import mathPractice from "./content/math-practice.json";
import { contextPractice } from "./content/context-practice";
import archived from "./content/archived-skills.json";
import supplemental from "./content/practice-skills.json";
import diagnostic from "./content/diagnostic-skills.json";
import recovery from "./content/mastery-skills.json";
import legacy from "./questions.json";
import authored from "./content/sat-questions.json";
import { SAT_SKILLS } from "./domain/sat-skills";
import { DIAGNOSTIC_DIFFICULTIES, DIAGNOSTIC_SECTIONS } from "./domain/diagnostic";
import type { Question } from "./core";

// Keep the larger vocabulary exercise deck searchable and available to direct
// skill practice. Mixed draws start from a section-balanced core.
export const coreQuestions=[...authored,...supplemental,...mathPractice,...contextPractice.slice(0,175)] as Question[];
export const activeQuestions = [...coreQuestions,...contextPractice.slice(175)] as Question[];
export const diagnosticQuestions = diagnostic as Question[];
export const masteryQuestions = recovery as Question[];
export const studyQuestions = [...activeQuestions, ...diagnosticQuestions, ...masteryQuestions, ...archived as Question[]];
export const legacyQuestions = legacy as Question[];
export const legacyActiveQuestions = legacyQuestions.filter(question => !question.retired);

// Previously assigned IDs remain resolvable, while new draws use the authored bank.
export const questions = [
  ...activeQuestions,
  ...(archived as Question[]).filter(q=>q.id.startsWith("practice-")).map(q=>({...q,retired:true})),
  ...legacyQuestions.map(question => ({ ...question, retired: true })),
];

export type PublicQuestion = Omit<Question, "correct" | "explanation" | "rights" | "source" | "retired">;
export function publicQuestion(q: Question): PublicQuestion {
  const { correct, explanation, rights, source, retired, ...publicData } = q;
  return publicData;
}

function matchingQuestions(section: string, category: string, difficulty: string, skill: string, holds?: ReadonlySet<string>) {
  return activeQuestions.filter(q =>
    !holds?.has("question:"+q.id) &&
    (section === "all" || q.section === section) &&
    (category === "all" || q.category === category) &&
    (difficulty === "all" || q.difficulty.toLowerCase() === difficulty) &&
    (skill === "all" || q.skill === skill),
  );
}

export function listQuestions(
  section: string, category: string, difficulty: string, skill: string,
  search: string, offset: number, count: number, holds?: ReadonlySet<string>,
) {
  const query = search.trim().toLowerCase();
  const eligible = matchingQuestions(section, category, difficulty, skill, holds);
  // Card practice narrows to one skill after holds, before text search or paging.
  const skillTotals: Record<string, number> = {};
  for (const q of eligible) {
    if (q.skill) skillTotals[q.skill] = (skillTotals[q.skill] ?? 0) + 1;
  }
  // A private note reopens a single item through the same eligibility filter.
  const pool = eligible.filter(q =>
    query.startsWith("#") ? q.id === search.trim().slice(1) :
    !query || [q.prompt, q.passage, q.category, SAT_SKILLS.find(item => item.id === q.skill)?.label, ...q.options]
      .some(value => value?.toLowerCase().includes(query)),
  );
  return {
    questions: pool.slice(offset, offset + count).map(publicQuestion),
    total: pool.length,
    // Practice uses the same filters except for free-text search.
    practiceTotal: eligible.length,
    skillTotals,
    nextOffset: offset + count < pool.length ? offset + count : null,
  };
}

export function selectQuestions(
  section: string,
  category: string,
  count: number,
  difficulty = "all",
  excluded: ReadonlySet<string> = new Set(),
  freshOnly = false,
  skill = "all",
  holds?: ReadonlySet<string>,
) {
  const pool = matchingQuestions(section, category, difficulty, skill, holds);
  // Fisher–Yates: every available question can be selected.
  const core = new Set(coreQuestions);
  const shuffled = skill==="all" && category==="all" ? pool.filter(q=>core.has(q)) : [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // Prefer unseen content; if the current bank is too small, fall back
  // to seen questions and let mastery verification ignore repeated IDs.
  // Distribute mixed sets across skills even when a single deck is large.
  const balance = (rows:Question[])=>{
    const rounds = new Map<string,number>();
    return rows.map(q=>{
      const id=q.skill??q.category;
      const round=rounds.get(id)??0;
      rounds.set(id,round+1);
      return {q,round};
    }).sort((a,b)=>a.round-b.round).map(({q})=>q);
  };
  const preferred = shuffled.filter(q=>!excluded.has(q.id));
  const fallback = freshOnly ? [] : shuffled.filter(q=>excluded.has(q.id));
  return [...balance(preferred),...balance(fallback)]
    .slice(0, Math.min(Math.max(1, count), 27))
    .map(publicQuestion);
}

export function selectDiagnosticQuestions(excluded: ReadonlySet<string>, holds?: ReadonlySet<string>) {
  return DIAGNOSTIC_SECTIONS.flatMap(({ section, categories }) =>
    categories.flatMap((category) =>
      DIAGNOSTIC_DIFFICULTIES.flatMap((difficulty) =>
        diagnosticQuestions.filter(q=>!holds?.has("question:"+q.id) && q.section===section && q.category===category &&
          q.difficulty.toLowerCase()===difficulty).sort((a,b)=>Number(excluded.has(a.id))-Number(excluded.has(b.id))).slice(0,1).map(publicQuestion),
      ),
    ),
  );
}
