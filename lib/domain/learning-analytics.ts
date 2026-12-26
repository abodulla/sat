import {
  releasedWork,
  outcome,
  type AcademicRoom,
} from "./teaching-evidence.ts";
import { eligible } from "./teaching.ts";
import {
  latestClassroomSubmissions,
  classroomSubmissionKey,
} from "./classroom-submission-index.ts";

export type Cohort = "all" | "assignment" | "assessment";
export type Observations = {
  room: AcademicRoom;
  starts: Map<string, string>;
  reviews: Map<string, number>;
};
const metrics = [
  "eligible",
  "started",
  "completed",
  "reviewed",
  "returned",
  "mastered",
] as const;
export type Metric = (typeof metrics)[number];
type WindowReport = Record<Metric, number | null> & {
  from: string;
  until: string;
  correct: number | null;
  total: number | null;
};
export type LearningReport = {
  generatedAt: string;
  cohort: Cohort;
  current: WindowReport;
  previous: WindowReport;
};

function windowTotals(from: number, until: number) {
  const sets = Object.fromEntries(
    metrics.map((m) => [m, new Set<string>()]),
  ) as Record<Metric, Set<string>>;
  const during = (at: number) => at >= from && at < until;
  let correct = 0,
    total = 0;
  function summarize(): WindowReport {
    const n = sets.eligible.size;
    // Do not reveal a small numerator or its small complement through a rate.
    const hide = (size: number) =>
      n > 0 && (n < 3 || (size > 0 && size < 3) || (n > size && n - size < 3));
    const counts = Object.fromEntries(
      metrics.map((m) => [m, hide(sets[m].size) ? null : sets[m].size]),
    ) as Record<Metric, number | null>;
    const hideGrades = counts.completed === null;
    return {
      ...counts,
      from: new Date(from).toISOString(),
      until: new Date(until).toISOString(),
      correct: hideGrades ? null : correct,
      total: hideGrades ? null : total,
    };
  }
  return {
    sets,
    during,
    until,
    summarize,
    grade: (s: { correct: number; total: number }) => {
      correct += s.correct;
      total += s.total;
    },
  };
}

// Compare events within each period, not a conversion funnel. A review today
// may follow a submission from last month. No historical review is inferred.
export function learningTotals(now: number, days: number, cohort: Cohort) {
  const end = now + 1,
    span = days * 86400000;
  const current = windowTotals(end - span, end),
    previous = windowTotals(end - 2 * span, end - span);
  const seen = new Set<string>();
  function include({ room, starts, reviews }: Observations) {
    if (seen.has(room.id)) return;
    seen.add(room.id);
    const submitted = latestClassroomSubmissions(room);
    const work = new Map(
      releasedWork(room, now).map((s) => [
        classroomSubmissionKey(s.studentId, s.assignmentId),
        s,
      ]),
    );
    for (const a of room.assignments) {
      if (
        cohort !== "all" &&
        (a.kind === "assignment" ? "assignment" : "assessment") !== cohort
      )
        continue;
      const available = Date.parse(a.rules?.starts ?? a.createdAt);
      for (const member of new Map(
        room.members.map((m) => [m.id, m]),
      ).values()) {
        const id = member.id;
        if (!eligible(a, id) || a.rules?.decisions?.[id] === "excused")
          continue;
        const joined = Date.parse(member.joinedAt);
        const key = classroomSubmissionKey(id, a.id);
        const result = work.get(key);
        const start = Date.parse(
          starts.get(key) ?? submitted.get(key)?.startedAt ?? "",
        );
        for (const window of [current, previous]) {
          if (!(Math.max(joined, available) < window.until)) continue;
          const { sets, during } = window;
          sets.eligible.add(id);
          if (start >= joined && during(start)) sets.started.add(id);
          if (
            !result ||
            result.total !== a.questionIds.length + a.customQuestions.length ||
            result.review.filter((item) => item.isCorrect).length !==
              result.correct
          )
            continue;
          if (during(Date.parse(result.submittedAt))) {
            sets.completed.add(id);
            window.grade(result);
          }
          const review = reviews.get(result.id);
          if (
            review !== undefined &&
            review >= Date.parse(result.submittedAt) &&
            during(review)
          )
            sets.reviewed.add(id);
          for (const lesson of room.teachingEvidence?.lessons ?? []) {
            if (lesson.submission !== result.id || lesson.learner !== id)
              continue;
            const asOf = (until: number) =>
              outcome(
                {
                  ...lesson,
                  checks: lesson.checks.filter(
                    (c) => c.answer && c.answer.at < until,
                  ),
                },
                result,
              );
            const before = asOf(window.until - span);
            const after = asOf(window.until);
            if (after.eligible > before.eligible) sets.returned.add(id);
            if (after.verified && !before.verified) sets.mastered.add(id);
          }
        }
      }
    }
  }
  return {
    include,
    report: (): LearningReport => ({
      generatedAt: new Date(now).toISOString(),
      cohort,
      current: current.summarize(),
      previous: previous.summarize(),
    }),
  };
}
