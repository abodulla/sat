import type { Classroom } from "../academy";
import { amend, type Input } from "../domain/lesson-actions";
import { eligible, held } from "../domain/teaching";
import type { Ledger, Answer } from "../domain/academic-review";
import { questionVersion } from "./academic-version";
import { workspaceRevision } from "../domain/workspace-revisions";
import { reject } from "./errors";

/** The lesson desk already previews scores and sends the complete room
 * revision with explicit confirmation. Preserve its independent owner audit. */
export function recordDeskRevision(
  room: Classroom & { academic?: Ledger },
  actor: string,
  input: Input,
) {
  const a = room.assignments.find((x) => x.id === input.assignment);
  if (!a || held(a))
    reject("Wait until feedback is released before revising scores.", 409);
  const ledger = (room.academic ??= { cases: [], corrections: [] });
  const rows: Answer[] = [];
  for (const s of room.submissions) {
    if (s.assignmentId !== a.id) continue;
    const item = s.review.find((q) => q.id === input.question);
    if (!item) continue;
    if (
      !room.members.some((m) => m.id === s.studentId) ||
      !eligible(a, s.studentId)
    )
      reject("Use the dispute board to review only current learners.", 409);
    rows.push({
      source: "classroom",
      assignment: a.id,
      attempt: s.id,
      date: s.submittedAt,
      version: questionVersion(item),
      item: structuredClone(item),
      score: s.correct,
      total: s.total,
    });
  }
  if (
    new Set(rows.map((r) => r.version)).size > 1 ||
    ledger.cases.some(
      (c) =>
        c.answer.assignment === a.id &&
        c.answer.item.id === input.question &&
        ["submitted", "assigned", "accepted"].includes(c.history.at(-1)!.state),
    )
  )
    reject("Review this question on the dispute board first.", 409);
  amend(room, actor, "teacher", input);
  const revision = ledger.corrections.length + 1;
  const id = workspaceRevision([room.id, revision, actor, input]);
  ledger.corrections.push({
    id,
    dispute: "desk-" + id,
    revision,
    by: actor,
    at: new Date().toISOString(),
    reason: String(input.reason),
    impacts: rows.map((row) => {
      const s = room.submissions.find((s) => s.id === row.attempt)!;
      const updated = s.review.find((q) => q.id === input.question)!;
      if (updated.correct !== row.item.correct)
        updated.explanation =
          "The classroom owner revised the key after review.";
      return { ...row, after: s.correct, updated: structuredClone(updated) };
    }),
  });
}
