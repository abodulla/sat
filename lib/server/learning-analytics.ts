import "server-only";
import { originalVersion } from "./academic-version";
import { reviewSkill } from "../domain/review-skill";
import { ACCOUNT_INDEX_BUCKETS } from "../domain/account-directory";
import { classroomSubmissionKey } from "../domain/classroom-submission-index";
import { learningTotals, type Cohort } from "../domain/learning-analytics";
import { releasedWork, type AcademicRoom } from "../domain/teaching-evidence";
import { kvGet, kvSetNX } from "./storage";

const reviewKey = (room: string, submission: string) =>
  "learning:opened:v1:" + room + ":" + submission;
export async function recordReview(room: string, submission: string) {
  return kvSetNX(reviewKey(room, submission), Date.now());
}

export async function learningReport(days: number, cohort: Cohort) {
  const now = Date.now();
  const totals = learningTotals(now, days, cohort);
  const directory = await Promise.all(
    ACCOUNT_INDEX_BUCKETS.map((b) =>
      kvGet<{ id: string }[]>("academy-admin-directory:v1:" + b),
    ),
  );
  const ids = Array.from(
    new Set(directory.flatMap((d) => d?.map((r) => r.id) ?? [])),
  );
  // Stream indexed rooms in bounded groups. Never return the underlying identifiers.
  for (let i = 0; i < ids.length; i += 8) {
    await Promise.all(
      ids.slice(i, i + 8).map(async (id) => {
        const room = await kvGet<AcademicRoom>("academy-room:" + id);
        if (!room || room.id !== id) return;
        const starts = new Map<string, string>(),
          reviews = new Map<string, number>();
        const reads: Array<() => Promise<void>> = [];
        for (const a of room.assignments) {
          for (const student of Object.keys(a.rules?.active ?? {})) {
            const round = a.rules?.retry?.[student] ?? 0;
            const attempt = round ? a.id + "." + round : a.id;
            reads.push(async () => {
              const at = await kvGet<string>(
                `academy-attempt:${id}:${attempt}:${student}`,
              );
              if (at) starts.set(classroomSubmissionKey(student, a.id), at);
            });
          }
        }
        const work = releasedWork(room, now);
        if (room.teachingEvidence) {
          const byId = new Map(work.map((s) => [s.id, s]));
          room.teachingEvidence.lessons = room.teachingEvidence.lessons.filter(
            (lesson) => {
              const source = byId.get(lesson.submission);
              return (
                source?.studentId === lesson.learner &&
                source.review.some(
                  (q) =>
                    originalVersion(room, source.id, q) === lesson.version &&
                    reviewSkill(q) === lesson.skill,
                )
              );
            },
          );
        }
        for (const s of work) {
          reads.push(async () => {
            const at = await kvGet<number>(reviewKey(id, s.id));
            if (at) reviews.set(s.id, at);
          });
        }
        for (let j = 0; j < reads.length; j += 8)
          await Promise.all(reads.slice(j, j + 8).map((load) => load()));
        totals.include({ room, starts, reviews });
      }),
    );
  }
  return totals.report();
}
