import type { MockExamResult } from "./exam-types.ts";

/** First occurrence wins; archived attempts are immutable learning records. */
export function mergeExamHistory(
  ...groups: readonly (readonly MockExamResult[])[]
): MockExamResult[] {
  const records = new Map<string, MockExamResult>();
  for (const group of groups)
    for (const result of group)
      if (!records.has(result.id)) records.set(result.id, result);
  return [...records.values()].sort(
    (a, b) =>
      b.completedAt.localeCompare(a.completedAt) || a.id.localeCompare(b.id),
  );
}

export interface ExamHistoryPage {
  records: MockExamResult[];
  nextCursor: string | null;
  total: number;
}
