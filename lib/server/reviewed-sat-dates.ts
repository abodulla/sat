import type { KeyValueStore } from "./storage/types.ts";

// This private key is maintained by reviewers, never by the family API.
// Legacy day strings have no revision. Reissues must use a new revision.
export async function reviewedSatDates(store: Pick<KeyValueStore, "get">) {
  const rows = await store.get<unknown>("verified-sat-dates:v1");
  const dates = new Map<string, string>();
  if (!Array.isArray(rows)) return dates;
  const ambiguous = new Set<string>();
  for (const entry of rows) {
    const legacy = typeof entry === "string";
    const day = legacy ? entry : entry?.day;
    if (
      typeof day !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day
    )
      continue;
    const revision = legacy ? "" : entry.revision;
    if (
      (!legacy &&
        (entry.status !== "approved" ||
          typeof revision !== "string" ||
          !/^[A-Za-z0-9_-]{1,80}$/.test(revision))) ||
      (dates.has(day) && dates.get(day) !== revision)
    ) {
      ambiguous.add(day);
    } else dates.set(day, revision);
  }
  for (const day of ambiguous) dates.delete(day);
  return dates;
}
