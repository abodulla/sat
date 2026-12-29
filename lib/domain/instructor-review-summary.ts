import type { Classroom } from "../academy.ts";
import { buildGradebook } from "./gradebook.ts";

// Use the same valid learner/activity pairs as the private gradebook. Project
// only aggregate evidence, never individual scores, answers or private feedback.
export function instructorReviewSummary(room: Classroom) {
  const rows = buildGradebook(room).filter((row) => row.submissionId !== null);
  const assignments = new Map<
    string,
    { at: number; right: number; total: number }
  >();
  let right = 0,
    total = 0;
  for (const row of rows) {
    const group = assignments.get(row.assignmentId) ?? {
      at: 0,
      right: 0,
      total: 0,
    };
    group.at = Math.max(group.at, Date.parse(row.submittedAt!));
    right += row.correct!;
    total += row.total!;
    group.right += row.correct!;
    group.total += row.total!;
    assignments.set(row.assignmentId, group);
  }
  const ordered = [...assignments.values()].sort((a, b) => b.at - a.at);
  const [latest, prior] = ordered;
  const trend =
    prior && latest.at !== prior.at
      ? Math.round((100 * latest.right) / latest.total) -
        Math.round((100 * prior.right) / prior.total)
      : null;
  return {
    id: room.id,
    name: room.name,
    submissions: rows.length,
    awaitingFeedback: rows.filter((row) => !row.feedback).length,
    accuracy: total ? Math.round((100 * right) / total) : null,
    trend,
    history: ordered
      .slice(0, 8)
      .reverse()
      .map(({ right, total }) => Math.round((100 * right) / total)),
  };
}
