import { academicProgress } from "./academic-progress.ts";
import { studentAnalytics, percent, type Counts } from "./student-analytics.ts";
import type { GuardianPermissions } from "./consent-links.ts";
import { parentAssignmentSummaries } from "./consent-summaries.ts";
import {
  outcome,
  releasedWork,
  type AcademicRoom,
} from "./teaching-evidence.ts";
import { reviewSkill, skillLabel } from "./review-skill.ts";
import { isReportedSatSource } from "./reported-sat-baseline.ts";
import type { Data, ReviewItem } from "./types.ts";

export const sectionName = { rw: "Reading and Writing", math: "Math" };
export function fraction(value: Counts) {
  return value.total
    ? value.correct + "/" + value.total + " (" + percent(value) + "%)"
    : "No graded responses";
}
export function familyResults(
  data: Data | undefined,
  rooms: AcademicRoom[],
  learner: string,
  grants: GuardianPermissions,
  mastery: { standard: boolean; advanced: boolean },
  originalVersion: (room: AcademicRoom, id: string, row: ReviewItem) => string,
  month = "",
  now = Date.now(),
  dependency?: (roomId: string, assignment: string) => void,
) {
  const within = (at: number) =>
    at <= now && (!month || new Date(at).toISOString().startsWith(month));
  const dated = (at: string) => within(Date.parse(at));
  const scores =
    grants.scores && data
      ? data.tests
          .flatMap(({ date, math, rw, source }) => {
            if (!dated(date) || !Number.isFinite(math) || !Number.isFinite(rw))
              return [];
            // Never echo arbitrary free text from a private test record.
            const label = source?.replace(/^Self-reported: /, "");
            return [
              {
                date,
                rw,
                math,
                source: isReportedSatSource(label) ? label : "Entered score",
              },
            ];
          })
          .sort((a, b) => b.date.localeCompare(a.date))
      : undefined;
  const sessions =
    data && (grants.scores || grants.activity)
      ? studentAnalytics(data, "all", "all", new Date(now)).sessions.filter(
          (s) => dated(s.date),
        )
      : [];
  const practice = sessions.filter((s) => s.source === "practice");
  const estimates =
    grants.scores && data
      ? academicProgress(data, practice, new Date(now)).estimates
      : undefined;
  const history =
    grants.scores && grants.activity
      ? sessions.map(({ date, correct, total, subjects, source }) => ({
          date,
          correct,
          total,
          subjects,
          source,
        }))
      : undefined;
  const activity = grants.activity
    ? {
        practice: practice.length,
        exams: sessions.length - practice.length,
        questions: practice.reduce((n, s) => n + s.total, 0),
      }
    : undefined;
  const assignments = grants.assignments
    ? parentAssignmentSummaries(
        rooms.map((room) => {
          const joined = Date.parse(
            room.members.find((m) => m.id === learner)?.joinedAt ?? "",
          );
          return {
            ...room,
            submissions: room.submissions.filter(
              (s) =>
                s.studentId === learner && Date.parse(s.submittedAt) >= joined,
            ),
          };
        }),
        learner,
        now,
      )
        .filter(
          (a) =>
            !month ||
            [a.submittedAt, a.dueAt].some((d) => d && d.slice(0, 7) === month),
        )
        .map(
          ({
            roomId,
            assignmentId,
            roomName,
            title,
            submittedAt,
            dueAt,
            status,
            correct,
            total,
          }) => {
            if (grants.scores && correct != null)
              dependency?.(roomId, assignmentId);
            return {
              roomName,
              title,
              submittedAt,
              dueAt,
              status,
              ...(grants.scores ? { correct, total } : {}),
            };
          },
        )
    : undefined;
  const milestones =
    grants.assignments && grants.activity && grants.scores && mastery.standard
      ? rooms
          .flatMap((room) => {
            const sources = new Map(
              releasedWork(room, now)
                .filter((r) => r.studentId === learner)
                .map((s) => [s.id, s]),
            );
            return (room.teachingEvidence?.lessons ?? []).flatMap((lesson) => {
              const source = sources.get(lesson.submission);
              if (
                !source ||
                lesson.learner !== learner ||
                lesson.assigned > now ||
                (lesson.level === "advanced" && !mastery.advanced)
              )
                return [];
              const item = source.review.find(
                (q) => originalVersion(room, source.id, q) === lesson.version,
              );
              if (!item || reviewSkill(item) !== lesson.skill) return [];
              const dates = [
                lesson.assigned,
                lesson.completed ?? 0,
                ...lesson.checks.map((c) => c.answer?.at ?? 0),
              ].filter((t) => t > 0 && within(t));
              if (!dates.length) return [];
              dependency?.(room.id, source.assignmentId);
              // A past month cannot acquire a check completed in a later month.

              const active = (t: number) =>
                t <= now &&
                (!month || new Date(t).toISOString().slice(0, 7) <= month);
              const completed =
                lesson.completed && active(lesson.completed)
                  ? lesson.completed
                  : undefined;
              const p = outcome(
                {
                  ...lesson,
                  completed,
                  checks: lesson.checks.filter(
                    (c) => c.answer && active(c.answer.at),
                  ),
                },
                source,
              );
              return [
                {
                  skill: skillLabel(lesson.skill)!,
                  room: room.name,
                  updated: Math.max(...dates),
                  level: lesson.level,
                  corrected: item.isCorrect,
                  completed,
                  verified: p.verified,
                  correct: p.correct,
                  independent: p.eligible,
                  required: p.required,
                  checkAfter: p.checkAfter,
                  delayed: p.followUp,
                  improved:
                    !!p.initialSize &&
                    p.initial < p.initialSize &&
                    p.followUp === true,
                },
              ];
            });
          })
          .sort((a, b) => b.updated - a.updated)
      : undefined;
  return { scores, estimates, history, activity, assignments, milestones };
}
export type FamilyResults = ReturnType<typeof familyResults>;

export function milestoneText(
  m: NonNullable<FamilyResults["milestones"]>[number],
) {
  const verified = m.verified
    ? m.level + " mastery verified"
    : m.level + " mastery in progress";
  const next =
    m.verified || m.corrected
      ? ""
      : m.checkAfter
        ? " · Delayed check eligible from " +
          new Date(m.checkAfter).toISOString().slice(0, 16).replace("T", " ") +
          " UTC"
        : " · First independent success needed before a delayed check";
  return [
    new Date(m.updated).toISOString().slice(0, 10) +
      " · " +
      m.room +
      " · " +
      m.skill,
    m.corrected
      ? "Source answer corrected. No further remediation required."
      : m.improved
        ? "Improved on the delayed check"
        : "No verified improvement yet",
    (m.completed ? "Lesson completed" : "Lesson assigned") + " · " + verified,
    m.correct +
      "/" +
      m.independent +
      " correct independent checks · " +
      m.required +
      " correct required",
    (m.delayed === undefined
      ? "Delayed check pending"
      : m.delayed
        ? "Delayed check passed"
        : "Delayed check needs another attempt") + next,
  ].join("\n");
}

export function reportText(
  r: FamilyResults,
  month: string,
  learner: string,
  recipient: string,
) {
  const lines = [
    "SAT Studio · " + month + " UTC",
    "Learner · " + learner,
    "Recipient · " + recipient,
    "",
  ];
  if (r.scores) {
    lines.push("Scores entered by the learner");
    for (const s of r.scores)
      lines.push(
        s.date +
          " · " +
          s.source +
          " · " +
          (s.rw + s.math) +
          " (Reading and Writing " +
          s.rw +
          ", Math " +
          s.math +
          ")",
      );
    if (!r.scores.length) lines.push("No recorded scores for this month.");
    lines.push(
      "Practice estimates · 95% Wilson intervals from fresh independent answers, not SAT scores.",
    );
    for (const s of r.estimates ?? [])
      lines.push(
        sectionName[s.section] +
          " · " +
          fraction(s) +
          " · " +
          (s.interval
            ? s.interval.low + "–" + s.interval.high + "%"
            : "At least eight answers needed"),
      );
  }
  if (r.activity)
    lines.push(
      "Completed · " +
        r.activity.practice +
        " practice sessions, " +
        r.activity.questions +
        " practice questions, " +
        r.activity.exams +
        " exams",
    );
  for (const s of r.history ?? [])
    lines.push(
      s.date.slice(0, 10) +
        " · " +
        (s.source === "practice" ? "Practice" : "Mock exam") +
        " · " +
        fraction(s),
    );
  if (r.assignments) {
    lines.push("Classroom work submitted or due this month");
    for (const a of r.assignments)
      lines.push(
        (a.submittedAt ?? a.dueAt)?.slice(0, 10) +
          " · " +
          a.roomName +
          " · " +
          a.title +
          " · " +
          a.status +
          (a.correct != null ? " · " + a.correct + "/" + a.total : ""),
      );
    if (!r.assignments.length)
      lines.push("No shared assignments in this period.");
  }
  if (r.milestones) {
    lines.push(
      "Follow-up progress · independent checks do not change homework grades.",
    );
    for (const m of r.milestones) lines.push(milestoneText(m));
    if (!r.milestones.length)
      lines.push("No eligible follow-up evidence for this month.");
  }
  const pending = r.milestones?.find((m) => !m.verified && !m.corrected);
  lines.push(
    "Next step · " +
      (pending
        ? "Revisit " +
          pending.skill +
          " and complete the next independent check when eligible."
        : r.assignments?.some(
              (a) => a.status === "pending" || a.status === "overdue",
            )
          ? "Check outstanding classroom deadlines."
          : "Choose one skill for fresh independent practice."),
  );
  return lines.join("\n");
}
