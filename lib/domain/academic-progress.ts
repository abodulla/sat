import { independent } from "./academic-evidence.ts";
import {
  completedLearningSessions,
  firstExposureTimes,
  type StudyHistory,
} from "./learning-evidence.ts";
import { masteryRecoveryCycles } from "./mastery-cycle.ts";
import { reviewSkill, skillLabel } from "./review-skill.ts";
import type { SatSkill } from "./sat-skills.ts";
import type { AnalyticsSession, Counts } from "./student-analytics.ts";
import type { ReviewItem, Section } from "./types.ts";

const empty = () => ({ correct: 0, total: 0 });
const day = 86_400_000;
const key = (s: Pick<AnalyticsSession, "source" | "id">) =>
  s.source + ":" + s.id;
const answered = (r: ReviewItem) =>
  r.answerType === "numeric"
    ? !!r.numericResponse?.trim()
    : Number.isInteger(r.selected) &&
      r.selected >= 0 &&
      r.selected < r.options.length;
const count = (metric: Counts, row: ReviewItem) => {
  metric.total++;
  if (row.isCorrect) metric.correct++;
};

// Report the uncertainty on practice accuracy, never convert an uncalibrated
// set into an SAT scale. Wilson intervals remain bounded at zero and 100%.
export function practiceEstimate({ correct, total }: Counts) {
  if (total < 8) return null;
  const p = correct / total,
    z = 1.96,
    scale = 1 + (z * z) / total;
  const centre = (p + (z * z) / (2 * total)) / scale;
  const radius =
    (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total)) / scale;
  return {
    low: Math.max(0, Math.round((centre - radius) * 100)),
    high: Math.min(100, Math.round((centre + radius) * 100)),
  };
}

type SkillRow = Counts & {
  skill: SatSkill;
  category: string;
  section: Section;
  label: string;
  fresh: Counts;
};
function addSkill(
  skills: Map<SatSkill, SkillRow>,
  row: ReviewItem,
  fresh: boolean,
) {
  const skill = reviewSkill(row);
  if (!skill) return;
  const item = skills.get(skill) ?? {
    skill,
    category: row.category,
    section: row.section,
    label: skillLabel(skill)!,
    ...empty(),
    fresh: empty(),
  };
  count(item, row);
  if (fresh) count(item.fresh, row);
  skills.set(skill, item);
  return item;
}

/** Weekly recaps deliberately use practice only. Compare Monday through
 * this instant with the same elapsed portion of the previous week (UTC).
 * Apply the activity filters only to the skill and confidence sections. */
export function academicProgress(
  data: StudyHistory,
  selected: AnalyticsSession[],
  now = new Date(),
  masteryAllowed = false,
) {
  const end = now.getTime();
  const start = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - ((now.getUTCDay() + 6) % 7),
  );
  const choices = new Set(selected.map(key));
  const first = firstExposureTimes(data);
  const practices = new Map(
    data.practices
      .slice()
      .reverse()
      .map((row) => [row.id, row]),
  );
  const evidence = completedLearningSessions(data)
    .filter((s) => Date.parse(s.date) <= end)
    .sort(
      (a, b) =>
        Date.parse(a.date) - Date.parse(b.date) || key(a).localeCompare(key(b)),
    );
  const attempts = new Set<string>();
  const groups = {
    high: empty(),
    medium: empty(),
    low: empty(),
    unknown: empty(),
  };
  const guessed = empty();
  const skills = new Map<SatSkill, SkillRow>();
  const estimates = { rw: empty(), math: empty() };
  const surprises = { high: new Set<string>(), low: new Set<string>() };
  const period = (offset: number) => ({
    from: start - offset,
    to: end - offset,
    submitted: 0,
    activeDays: new Set<string>(),
    attempts: 0,
    accuracy: empty(),
    missing: 0,
    skills: new Map<SatSkill, SkillRow>(),
  });
  const current = period(0),
    previous = period(7 * day);
  for (const session of evidence) {
    const at = Date.parse(session.date);
    const selectedSession = choices.has(key(session));
    const record =
      session.source === "practice" ? practices.get(session.id) : undefined;
    const week =
      record && [current, previous].find((w) => at >= w.from && at <= w.to);
    if (week && record) {
      week.submitted++;
      week.activeDays.add(new Date(at).toISOString().slice(0, 10));
      week.missing += Math.max(0, record.total - session.review.length);
    }
    for (const row of session.review) {
      const fresh =
        first.get(row.id) === at &&
        !attempts.has(row.id) &&
        independent(row) &&
        record?.kind !== "diagnostic" &&
        !row.id.startsWith("diagnostic-");
      attempts.add(row.id);
      if (week) {
        count(week.accuracy, row);
        if (answered(row)) week.attempts++;
        if (fresh) addSkill(week.skills, row, true);
      }
      if (!selectedSession) continue;
      const item = addSkill(skills, row, fresh);
      if (!record || !answered(row)) continue;
      if (fresh) count(estimates[row.section], row);
      if (row.guessed) count(guessed, row);
      const level = record.reflections?.[row.id]?.confidence ?? "unknown";
      count(groups[level], row);
      if (
        (level === "low" && row.isCorrect) ||
        (level === "high" && !row.isCorrect)
      )
        surprises[level].add(item?.label ?? row.category);
    }
  }
  const summary = (week: typeof current) => {
    let mastery = null;
    if (masteryAllowed) {
      const cycles = masteryRecoveryCycles({
        practices: data.practices.filter((p) => Date.parse(p.date) <= week.to),
        mockExams: data.mockExams?.filter(
          (e) => Date.parse(e.completedAt) <= week.to,
        ),
        bookmarks: data.bookmarks,
      });
      mastery = {
        verified: cycles.filter((c) => c.status === "verified").length,
        building: cycles.filter((c) => c.status === "building").length,
        total: cycles.length,
      };
    }
    return {
      from: week.from,
      to: week.to,
      sessions: week.submitted,
      days: week.activeDays.size,
      attempts: week.attempts,
      accuracy: week.accuracy,
      missing: week.missing,
      mastery,
    };
  };
  const matches = [...current.skills.values()].flatMap((row) => {
    const prior = previous.skills.get(row.skill);
    if (!prior || Math.min(prior.total, row.total) < 2) return [];
    return [
      {
        label: row.label,
        previous: prior,
        current: row,
        change: Math.round(
          100 * (row.correct / row.total - prior.correct / prior.total),
        ),
      },
    ];
  });
  const rank = (a: SkillRow, b: SkillRow) =>
    a.correct / a.total - b.correct / b.total ||
    b.total - a.total ||
    a.label.localeCompare(b.label);
  const focus = [...current.skills.values()]
    .filter((s) => s.total >= 2 && s.correct < s.total)
    .sort(rank)[0];
  return {
    current: summary(current),
    previous: summary(previous),
    matches,
    focus,
    skills: [...skills.values()].sort(rank),
    groups,
    guessed,
    highMisses: [...surprises.high],
    lowSuccesses: [...surprises.low],
    estimates: (["rw", "math"] as const).map((section) => ({
      section,
      ...estimates[section],
      interval: practiceEstimate(estimates[section]),
    })),
  };
}
