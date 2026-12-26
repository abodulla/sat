import type {
  Answer,
  Correction,
  Impact,
  Ledger,
  Preview,
} from "../domain/academic-review.ts";
import type { Data, ReviewItem } from "../domain/types.ts";
import type { MockExamResult } from "../domain/exam-types.ts";
import { parseMathResponse } from "../domain/math-response.ts";
import { workspaceRevision as digest } from "../domain/workspace-revisions.ts";
import { questionVersion } from "./academic-version.ts";
import { reject } from "./errors.ts";

export function revised(item: ReviewItem, key: string): ReviewItem {
  const explanation = "The answer key was revised after academic review.";
  if (item.answerType === "numeric") {
    const expected = parseMathResponse(key);
    if (expected === null || key.length > 40)
      reject("Enter a valid number or fraction.");
    const actual = parseMathResponse(item.numericResponse ?? "");
    return {
      ...item,
      explanation,
      numericAnswer: key,
      isCorrect: actual !== null && Math.abs(actual - expected) <= 1e-8,
    };
  }
  const correct = Number(key);
  if (!/^\d+$/.test(key) || !item.options[correct])
    reject("Choose a valid response.");
  return {
    ...item,
    explanation,
    correct,
    isCorrect: item.selected === correct,
  };
}

const matches = (a: Answer, b: Answer) =>
  a.source === b.source &&
  a.attempt === b.attempt &&
  a.date === b.date &&
  a.item.id === b.item.id;

export function prepare(
  rows: Answer[],
  ledger: Ledger,
  dispute: string,
  actor: string,
  reason: string,
  key: string,
  reverseOf?: string,
): { preview: Omit<Preview, "effects">; impacts: Impact[] } {
  const c = ledger.cases.find((x) => x.id === dispute);
  const previous =
    reverseOf &&
    ledger.corrections.find(
      (x) => x.id === reverseOf && x.dispute === dispute && !x.reverseOf,
    );
  if (
    !c ||
    c.reviewer !== actor ||
    c.history.at(-1)?.state !== (reverseOf ? "applied" : "accepted")
  )
    reject("Accept the dispute and confirm the assigned reviewer first.", 409);
  if (reverseOf && !previous) reject("Revision unavailable.", 409);
  const source = c.answer;
  const candidates = previous
    ? previous.impacts.map((original) => {
        const row = rows.find((r) => matches(r, original));
        if (
          !row ||
          digest(row.item) !== digest(original.updated) ||
          row.score !== original.after
        )
          reject("The graded work changed after this revision.", 409);
        return { row, updated: original.item };
      })
    : rows
        .filter(
          (row) =>
            row.assignment === source.assignment &&
            row.version === source.version,
        )
        .map((row) => ({ row, updated: revised(row.item, key) }));
  if (!candidates.some(({ row }) => matches(source, row)))
    reject("The submitted evidence has changed. Reopen the review.", 409);
  if (
    !previous &&
    String(source.item.numericAnswer ?? source.item.correct) === key
  )
    reject("Choose a different key.");
  const impacts: Impact[] = candidates.map(({ row, updated }) => {
    const after =
      row.score + Number(updated.isCorrect) - Number(row.item.isCorrect);
    if (after < 0 || after > row.total)
      reject("Resolve manually adjusted scores first.", 409);
    return { ...row, updated, after };
  });
  const revision = ledger.corrections.length + 1;
  const token = digest([actor, c, revision, impacts, reason, reverseOf]);
  return {
    impacts,
    preview: {
      version: impacts[0].version,
      originalKey: String(
        impacts[0].item.numericAnswer ?? impacts[0].item.correct,
      ),
      token,
      revision,
      reason,
      dispute,
      reverseOf,
      key: previous
        ? String(source.item.numericAnswer ?? source.item.correct)
        : key,
      changes: impacts.map(
        ({ source, attempt, date, score, after, total }) => ({
          source,
          attempt,
          date,
          score,
          after,
          total,
        }),
      ),
    },
  };
}

/** Replay in revision order. Match captured responses, never just a bank ID.
 * Reverse iteration strips projections from browser saves before checking receipts. */
export function project(data: Data, changes: Correction[], undo = false): Data {
  if (!changes.length) return data;
  const byAttempt = new Map<string, Impact[]>();
  for (const change of undo ? [...changes].reverse() : changes) {
    for (const impact of change.impacts) {
      const key = JSON.stringify([impact.source, impact.attempt, impact.date]);
      const list = byAttempt.get(key) ?? [];
      list.push(impact);
      byAttempt.set(key, list);
    }
  }
  function review(
    source: string,
    id: string,
    date: string,
    items: ReviewItem[],
  ) {
    const list = byAttempt.get(JSON.stringify([source, id, date]));
    if (!list) return items;
    return items.map((item) => {
      for (const impact of list) {
        const from = undo ? impact.updated : impact.item;
        if (
          item.id === from.id &&
          questionVersion(item) === questionVersion(from) &&
          item.selected === from.selected &&
          item.numericResponse === from.numericResponse
        )
          item = undo ? impact.item : impact.updated;
      }
      return item;
    });
  }
  function exam(e: MockExamResult) {
    let delta = 0;
    const modules = e.modules.map((m) => {
      const items = review("exam", e.id, e.completedAt, m.review);
      if (items === m.review) return m;
      const correct = items.filter((x) => x.isCorrect).length;
      delta += correct - m.correct;
      return { ...m, review: items, correct };
    });
    return { ...e, modules, correct: e.correct + delta };
  }
  return {
    ...data,
    practices: data.practices.map((p) => {
      if (!p.review) return p;
      const items = review("practice", p.id, p.date, p.review);
      if (items === p.review) return p;
      const stats = structuredClone(p.categoryStats);
      items.forEach((q, i) => {
        if (Object.hasOwn(stats, q.category))
          stats[q.category].correct +=
            Number(q.isCorrect) - Number(p.review![i].isCorrect);
      });
      return {
        ...p,
        review: items,
        correct: items.filter((x) => x.isCorrect).length,
        categoryStats: stats,
      };
    }),
    ...(data.mockExams ? { mockExams: data.mockExams.map(exam) } : {}),
  };
}
