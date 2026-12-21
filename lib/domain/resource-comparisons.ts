import {
  duplicateAudit,
  reviewCandidate,
  type DuplicateMatch,
} from "./duplicate-audit.ts";
import type { Resource } from "./resources.ts";
type Row = Pick<Resource, "id" | "series" | "institution" | "material">;
export function resourceMatches<T extends Row>(subject: T, rows: readonly T[]) {
  if (subject.material.kind !== "question") return [];
  const candidates = rows.filter(
    (r) =>
      r.institution === subject.institution &&
      r.series !== subject.series &&
      r.material.kind === "question",
  );
  const reasons = new Map<string, Set<DuplicateMatch["type"]>>();
  duplicateAudit(
    {
      practice: [
        reviewCandidate(subject.id, subject.material.question),
        ...candidates.flatMap((r) =>
          r.material.kind === "question"
            ? [reviewCandidate(r.id, r.material.question)]
            : [],
        ),
      ],
      mastery: [],
      diagnostic: [],
      protected: [],
    },
    (match) => {
      if (match.left !== subject.id) return;
      const found = reasons.get(match.right) ?? new Set();
      found.add(match.type);
      reasons.set(match.right, found);
    },
  );
  return candidates.flatMap((row) => {
    const types = reasons.get(row.id);
    return types ? [{ row, types: [...types] }] : [];
  });
}
export function comparisonKey(matches: ReturnType<typeof resourceMatches>) {
  // Resource IDs identify immutable editions. Require a fresh comparison when
  // a concurrent submission adds a candidate while the reviewer is working.
  return matches
    .map((m) => m.row.id)
    .sort()
    .join(",");
}
