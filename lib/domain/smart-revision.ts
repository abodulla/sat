import { completedLearningSessions } from "./learning-evidence.ts";
import type { MasteryRecovery } from "./mastery-cycle.ts";
import { reviewSkill } from "./review-skill.ts";
import { SAT_SKILLS } from "./sat-skills.ts";
import type { Data } from "./types.ts";

const day = 86400000;
export function smartRevision(
  data: Pick<Data, "practices" | "mockExams">,
  cycles: MasteryRecovery[],
  now = Date.now(),
) {
  const history = completedLearningSessions(data).sort(
    (a, b) => Date.parse(a.date) - Date.parse(b.date),
  );
  return SAT_SKILLS.flatMap((skill) => {
    const seen = new Set<string>();
    let streak = 0,
      last = 0,
      misses = 0;
    for (const session of history) {
      for (const row of session.review) {
        if (reviewSkill(row) !== skill.id) continue;
        const independent =
          !seen.has(row.id) && !row.assisted && !row.guessed && !row.reviewRequested && row.isCorrect;
        seen.add(row.id);
        if (independent) streak++;
        else if (!row.isCorrect || row.guessed || row.reviewRequested) {
          streak = 0;
          misses++;
        } else continue;
        last = Date.parse(session.date);
      }
    }
    const cycle = cycles.find(
      (c) => c.skill === skill.id && c.status !== "verified",
    );
    if (!last && !cycle) return [];
    const delayed =
      cycle && cycle.newCorrect >= cycle.required && cycle.checkAfter;
    const due = delayed
      ? Date.parse(delayed)
      : cycle
        ? Date.parse(cycle.lastMistakeAt)
        : last +
          day * (streak >= 5 ? 14 : streak >= 3 ? 7 : streak >= 2 ? 3 : 1);
    if (!Number.isFinite(due)) return [];
    return [
      {
        ...skill,
        due,
        ready: due <= now,
        misses,
        reason: delayed
          ? "Independent check"
          : cycle
            ? "Recover a missed skill"
            : "Spaced review",
      },
    ];
  }).sort(
    (a, b) =>
      Number(b.ready) - Number(a.ready) ||
      (a.ready ? b.misses - a.misses : 0) ||
      a.due - b.due ||
      a.label.localeCompare(b.label),
  );
}
