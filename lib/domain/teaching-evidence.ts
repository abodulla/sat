import type { Classroom, ClassroomSubmission } from "../academy.ts";
import type { ReviewItem } from "./types.ts";
import { independent, released } from "./academic-evidence.ts";
import { latestClassroomSubmissions } from "./classroom-submission-index.ts";
import { eligible } from "./teaching.ts";
import { reviewSkill } from "./review-skill.ts";
import type { RubricAssessment } from "./teacher-rubric.ts";

export const delayMs = 48 * 60 * 60 * 1000;
export const rubricVersion = "Process rubric v1 · four criteria, 0–4";
export type Check = {
  id: string;
  issued: number;
  answer?: { at: number; item: ReviewItem };
};
export type Lesson = {
  id: string;
  learner: string;
  submission: string;
  version: string;
  skill: string;
  instruction: string;
  level: "standard" | "advanced";
  assigned: number;
  completed?: number;
  checks: Check[];
};
export type Calibration = {
  id: string;
  submission: string;
  grant: string;
  peer: string;
  owner: string;
  rubric: string;
  prior?: RubricAssessment;
  opened: number;
  scores: Record<string, RubricAssessment>;
  decision?: {
    time: number;
    by: string;
    selected: "owner" | "peer" | "keep";
    reason: string;
  };
};
export type EvidenceState = { lessons: Lesson[]; samples: Calibration[] };
export type AcademicRoom = Classroom & { teachingEvidence?: EvidenceState };

export function releasedWork(room: Classroom, now = Date.now()) {
  const assignments = new Map(room.assignments.map((a) => [a.id, a]));
  const members = new Map(
    room.members.map((m) => [m.id, Date.parse(m.joinedAt)]),
  );
  return [...latestClassroomSubmissions(room).values()]
    .sort(
      (a, b) =>
        Date.parse(b.submittedAt) - Date.parse(a.submittedAt) ||
        b.id.localeCompare(a.id),
    )
    .filter((s) => {
      const a = assignments.get(s.assignmentId);
      if (
        !a ||
        !released(a, now) ||
        !eligible(a, s.studentId) ||
        a.rules?.decisions?.[s.studentId] ||
        !members.has(s.studentId) ||
        !(Date.parse(s.submittedAt) >= members.get(s.studentId)!) ||
        !Array.isArray(s.review) ||
        s.total !== s.review.length
      )
        return false;
      return true;
    });
}

/** One response per currently eligible learner per immutable version. No subgroup filters. */
export function optionCounts(
  work: ClassroomSubmission[],
  versionOf: (q: ReviewItem) => string,
) {
  const groups = new Map<string, Map<string, ReviewItem>>();
  for (const s of work)
    for (const q of s.review) {
      const version = versionOf(q);
      const rows = groups.get(version) ?? new Map<string, ReviewItem>();
      if (!rows.has(s.studentId)) rows.set(s.studentId, q);
      groups.set(version, rows);
    }
  return Array.from(groups).flatMap(([version, rows]) => {
    if (rows.size < 3) return [];
    const answers = [...rows.values()],
      item = answers[0];
    const numeric = item.answerType === "numeric";
    const selected = answers.filter((q) =>
      numeric
        ? !!q.numericResponse?.trim()
        : q.selected >= 0 && q.selected < q.options.length,
    );
    const correct = selected.filter((q) => q.isCorrect).length;
    const counts = numeric
      ? []
      : item.options.map((label, index) => {
          const count = selected.filter((q) => q.selected === index).length;
          return {
            label,
            count,
            key: index === item.correct,
            frequent:
              index !== item.correct &&
              count >= 2 &&
              count * 4 >= selected.length,
          };
        });
    return [
      {
        version,
        prompt: item.prompt,
        passage: item.passage,
        numeric,
        total: rows.size,
        skipped: rows.size - selected.length,
        correct,
        incorrect: selected.length - correct,
        counts,
      },
    ];
  });
}

/** Fresh checks are issued by the server after the lesson. Assisted, guessed
 * and repeated answers never count, even when they were correct. */
export function outcome(lesson: Lesson, source: ClassroomSubmission) {
  const seen = new Set(source.review.map((q) => q.id));
  const eligible: NonNullable<Check["answer"]>[] = [];
  const required = lesson.level === "advanced" ? 5 : 2;
  let first: number | undefined;
  let matched: Check["answer"];
  let correct = 0;
  for (const check of lesson.checks) {
    if (seen.has(check.id)) continue;
    seen.add(check.id);
    const a = check.answer;
    if (
      !lesson.completed ||
      check.issued < lesson.completed ||
      !a ||
      a.at < check.issued ||
      a.item.id !== check.id ||
      reviewSkill(a.item) !== lesson.skill ||
      !independent(a.item)
    )
      continue;
    eligible.push(a);
    if (first !== undefined && check.issued >= first + delayMs) matched = a;
    if (a.item.isCorrect) {
      first ??= a.at;
      correct++;
    }
  }
  const baseline = source.review.filter(
    (q) => reviewSkill(q) === lesson.skill && independent(q),
  );
  const initial = baseline.filter((q) => q.isCorrect).length;
  const verified = !!matched?.item.isCorrect && correct >= required;
  return {
    required,
    correct,
    eligible: eligible.length,
    verified,
    initial,
    initialSize: baseline.length,
    checkAfter: first === undefined ? undefined : first + delayMs,
    followUp: matched?.item.isCorrect,
    followUpAt: matched?.at,
  };
}

/** Compare the same learners and same skill, weighting each learner equally. */
export function reteaching(
  rows: { lesson: Lesson; source: ClassroomSubmission }[],
) {
  const bySkill = new Map<string, Map<string, (typeof rows)[number]>>();
  for (const row of rows) {
    const { skill, learner, assigned } = row.lesson;
    const group = bySkill.get(skill) ?? new Map();
    if ((group.get(learner)?.lesson.assigned ?? 0) < assigned)
      group.set(learner, row);
    bySkill.set(skill, group);
  }
  return Array.from(bySkill, ([skill, group]) => {
    const rows = [...group.values()];
    const results = rows.map(({ lesson, source }) => outcome(lesson, source));
    const paired = results.filter(
      (r) => r.initialSize && r.followUp !== undefined,
    );
    const initial = paired.reduce(
      (sum, r) => sum + r.initial / r.initialSize,
      0,
    );
    const later = paired.filter((r) => r.followUp).length;
    return {
      skill,
      eligible: rows.length,
      participating: rows.filter((r) => r.lesson.completed).length,
      matched: paired.length,
      missing: rows.length - paired.length,
      from: Math.min(...rows.map((r) => Date.parse(r.source.submittedAt))),
      to: Math.max(
        ...rows.map((r) => r.lesson.assigned),
        ...results.map((r) => r.followUpAt ?? 0),
      ),
      before: paired.length ? initial / paired.length : null,
      after: paired.length ? later / paired.length : null,
    };
  });
}
