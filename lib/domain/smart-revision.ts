import {
  completedLearningSessions,
  firstExposureTimes,
  type StudyHistory,
} from "./learning-evidence.ts";
import type { MasteryRecovery } from "./mastery-cycle.ts";
import { reviewSkill } from "./review-skill.ts";
import { SAT_SKILLS } from "./sat-skills.ts";

const day = 86400000;

type Evidence = {
  seen: Set<string>;
  last: number;
  streak: number;
  misses: number;
  assisted: number;
  pendingHelp: boolean;
  correct: number;
};

/** Keep completed evidence separate from requests to save a question. A
 * repeat cannot raise a streak or push a due date further into the future. */
export function smartRevision(
  data: StudyHistory,
  cycles: MasteryRecovery[],
  now = Date.now(),
) {
  const seenAt = firstExposureTimes(data);
  const history = completedLearningSessions(data).sort(
    (a, b) => Date.parse(a.date) - Date.parse(b.date),
  );
  const evidence = new Map<string, Evidence>();
  for (const session of history) {
    for (const row of session.review) {
      const id = reviewSkill(row);
      if (!id) continue;
      const item = evidence.get(id) ?? {
        seen: new Set<string>(),
        last: 0,
        streak: 0,
        misses: 0,
        assisted: 0,
        pendingHelp: false,
        correct: 0,
      };
      const fresh =
        !item.seen.has(row.id) &&
        (seenAt.get(row.id) ?? Infinity) >= Date.parse(session.date);
      item.seen.add(row.id);
      evidence.set(id, item);
      if (row.assisted) item.assisted++;
      if (!row.isCorrect || row.guessed || row.reviewRequested) {
        item.misses++;
        item.streak = 0;
      } else if (row.assisted) {
        // A successful hint deserves a follow-up, without erasing the
        // learner's earlier independent progress or recording an error.
        item.pendingHelp = true;
        if (!item.last) item.last = Date.parse(session.date);
        continue;
      } else if (fresh) {
        item.correct++;
        item.streak++;
        item.pendingHelp = false;
      } else continue;
      item.last = Date.parse(session.date);
    }
  }

  return SAT_SKILLS.flatMap((skill) => {
    const cycle = cycles.find(
      (c) => c.skill === skill.id && c.status !== "verified",
    );
    const item = evidence.get(skill.id);
    if (!item?.last && !cycle) return [];
    const {
      last = 0,
      misses = 0,
      streak = 0,
      assisted = 0,
      pendingHelp = false,
      correct = 0,
    } = item ?? {};
    const delay =
      cycle && cycle.newCorrect >= cycle.required && cycle.checkAfter;
    const interval = streak >= 5 ? 14 : streak >= 3 ? 7 : streak >= 2 ? 3 : 1;
    const due = delay
      ? Date.parse(delay)
      : cycle
        ? Date.parse(cycle.lastMistakeAt)
        : pendingHelp
          ? last
          : last + day * interval;
    if (!Number.isFinite(due)) return [];

    const reason = delay
      ? "Independent check"
      : cycle
        ? "Recover a missed skill"
        : pendingHelp
          ? "Practice without help"
          : "Spaced review";
    const detail = delay
      ? `You met the ${cycle.required}-answer goal. Try one new question in a separate session at least 48 hours after your first success.`
      : cycle
        ? `${misses} ${misses === 1 ? "answer" : "answers"} missed, guessed or marked for review. You have ${cycle.newCorrect} of ${cycle.required} new correct answers without help.`
        : pendingHelp
          ? `You used help on ${assisted} ${assisted === 1 ? "answer" : "answers"}. Try a new question independently.`
          : `Your last ${streak} new ${streak === 1 ? "answer was" : "answers were"} correct without help. Review after ${interval} ${interval === 1 ? "day" : "days"}.`;
    // Sort due work by weaker independent accuracy, then frequency and age.
    // A repeat miss remains useful evidence of a recurring difficulty.
    const accuracy = correct / Math.max(1, item?.seen.size ?? 0);
    return [
      {
        ...skill,
        due,
        ready: due <= now,
        misses,
        reason,
        detail,
        accuracy,
        recovery: Boolean(cycle),
      },
    ];
  }).sort(
    (a, b) =>
      Number(b.ready) - Number(a.ready) ||
      (a.ready && b.ready
        ? Number(b.recovery) - Number(a.recovery) ||
          a.accuracy - b.accuracy ||
          b.misses - a.misses
        : 0) ||
      a.due - b.due ||
      a.label.localeCompare(b.label),
  );
}
