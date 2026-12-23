import { MINI_SIZE } from "./exam-types.ts";
import { completedLearningSessions } from "./learning-evidence.ts";
import { reviewSkill } from "./review-skill.ts";
import type { SatSkill } from "./sat-skills.ts";
import type { Data, Question, ReviewItem, Section } from "./types.ts";

export type SkillPerformance = {
  skill: SatSkill;
  correct: number;
  total: number;
};
export type MiniPreview = {
  section: Section;
  skills: (SkillPerformance & { count: number })[];
};

export function skillPerformance(
  review: readonly ReviewItem[],
  limit = Infinity,
) {
  const skills = new Map<SatSkill, SkillPerformance>();
  for (const q of review) {
    const skill = reviewSkill(q);
    if (!skill) continue;
    const row = skills.get(skill) ?? { skill, correct: 0, total: 0 };
    if (row.total >= limit) continue;
    row.total++;
    if (q.isCorrect) row.correct++;
    skills.set(skill, row);
  }
  return [...skills.values()].sort(
    (a, b) =>
      a.correct / a.total - b.correct / b.total ||
      b.total - a.total ||
      a.skill.localeCompare(b.skill),
  );
}

/** Only the caller's active practice pool is eligible. Never substitute unrelated
 * questions or repeat a saved item to fill a short set. */
export function planMiniExams(
  data: Pick<Data, "practices" | "mockExams" | "activePractice" | "bookmarks">,
  practice: readonly Pick<
    Question,
    "section" | "skill" | "id" | "retired" | "category"
  >[],
  holds: ReadonlySet<string>,
  protectedIds: ReadonlySet<string>,
) {
  const answers = completedLearningSessions(data)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .flatMap((session) => session.review);
  const used = new Set([
    ...answers.map((q) => q.id),
    ...data.practices.flatMap((p) => p.questionIds ?? []),
    ...(data.activePractice?.questionIds ?? []),
    ...(data.bookmarks ?? []).map((b) => b.question.id),
  ]);
  const priorities = skillPerformance(answers, 8).filter(
    (row) => row.correct < row.total,
  );
  return (["rw", "math"] as const).flatMap((section) => {
    const available = new Map<SatSkill, string[]>();
    for (const item of practice) {
      if (
        item.section !== section ||
        item.retired ||
        used.has(item.id) ||
        holds.has("question:" + item.id) ||
        protectedIds.has(item.id)
      )
        continue;
      const skill = reviewSkill(item);
      if (!skill) continue;
      const pool = available.get(skill) ?? [];
      pool.push(item.id);
      used.add(item.id);
      available.set(skill, pool);
    }
    const candidates = priorities
      .filter((row) => available.has(row.skill))
      .map((row) => ({ ...row, count: 0 }));
    // Share the set across up to three weak skills, in accuracy order. Use
    // another weak skill only if the first three cannot supply five items.
    let remaining = MINI_SIZE;
    for (let start = 0; remaining && start < candidates.length; start += 3) {
      const group = candidates.slice(start, start + 3);
      for (let round = 0; remaining && round < MINI_SIZE; round++) {
        for (const row of group) {
          if (!remaining || row.count >= available.get(row.skill)!.length)
            continue;
          row.count++;
          remaining--;
        }
      }
    }
    if (remaining) return [];
    const skills = candidates.filter((row) => row.count);
    return [{ preview: { section, skills }, available }];
  });
}
