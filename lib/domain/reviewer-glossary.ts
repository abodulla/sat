import { reject } from "../server/errors.ts";

type Decision = {
  status: "approved" | "rejected";
  reviewer: string;
  at: number;
  note: string;
};

export type Definition = {
  english: string;
  arabic: string;
  meaning: string;
  example: string;
};

export type TermRevision = Definition & {
  author: string;
  at: number;
  decision?: Decision;
};
export type Term = { id: string; versions: TermRevision[] };

const normalize = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
const arabic = /\p{Script=Arabic}/u;
const englishField = (value: unknown, max: number, name: string) => {
  if (
    typeof value !== "string" ||
    !/[a-z]/i.test(value) ||
    arabic.test(value) ||
    value.length > max
  )
    reject("Provide " + name + " in English (up to " + max + " characters).");
  return value.trim();
};

export function approvedRevision(term: Term) {
  return term.versions.findLast((v) => v.decision?.status === "approved");
}

export function updateGlossary(
  terms: Term[],
  actor: string,
  input: Record<string, unknown>,
  now: number,
): Term[] {
  const { action, id, version } = input;
  const existing = terms.find((t) => t.id === id);
  const latest = existing?.versions.at(-1);
  if (
    (id !== undefined && (!existing || existing.versions.length !== version)) ||
    (id === undefined && version !== undefined)
  )
    reject("This entry has changed. Reload the glossary.", 409);

  if (action === "submit") {
    if (latest && !latest.decision)
      reject("Review the pending version first.", 409);
    const english = englishField(input.english, 100, "a term");
    const pair = input.arabic;
    if (
      typeof pair !== "string" ||
      pair.length > 100 ||
      !/\p{Script=Arabic}/u.test(pair) ||
      !/\p{L}/u.test(pair) ||
      /[^\p{Script=Arabic}\p{M}\d\s()/-]/u.test(pair)
    )
      reject(
        "Enter the paired Arabic term for reviewers (up to 100 characters).",
      );
    const next: TermRevision = {
      english,
      arabic: pair.trim(),
      meaning: englishField(input.meaning, 600, "a definition"),
      example: englishField(input.example, 600, "an example"),
      author: actor,
      at: now,
    };
    // Retain earlier approved labels as aliases, even after a rename.
    for (const other of terms) {
      if (
        other.id !== id &&
        other.versions.some(
          (v) =>
            v.decision?.status !== "rejected" &&
            (normalize(v.english) === normalize(next.english) ||
              normalize(v.arabic) === normalize(next.arabic)),
        )
      )
        reject(
          "This term already has a current, pending or superseded entry. Revise that entry instead.",
          409,
        );
    }
    if (existing) existing.versions.push(next);
    else terms.unshift({ id: crypto.randomUUID(), versions: [next] });
  } else if (action === "approve" || action === "reject") {
    if (!latest || latest.decision)
      reject("Only pending versions can be reviewed.", 409);
    if (latest.author === actor)
      reject("Another reviewer must decide on your submission.", 403);
    latest.decision = {
      status: action === "approve" ? "approved" : "rejected",
      note: englishField(input.note, 400, "a review comment"),
      reviewer: actor,
      at: now,
    };
  } else reject("Choose a glossary action.");
  return terms;
}

/** Match literal words and phrases, avoiding user-supplied regular expressions. */
export function supersededTerms(terms: Term[], text: string) {
  const input = normalize(text);
  const matches = new Map<string, string>();
  const word = /[\p{L}\p{N}\p{M}]/u;
  for (const term of terms) {
    const current = approvedRevision(term);
    if (!current) continue;
    for (const version of term.versions) {
      if (version.decision?.status !== "approved") continue;
      for (const field of ["english", "arabic"] as const) {
        const needle = normalize(version[field]);
        const replacement = normalize(current[field]);
        if (needle === replacement) continue;
        for (
          let i = input.indexOf(needle);
          i >= 0;
          i = input.indexOf(needle, i + 1)
        ) {
          if (
            word.test(input[i - 1] ?? "") ||
            word.test(input[i + needle.length] ?? "")
          )
            continue;
          // A rename can extend a phrase, e.g. "slope" to "slope coefficient".
          const start = i - replacement.indexOf(needle);
          if (
            start >= 0 &&
            replacement.includes(needle) &&
            input.startsWith(replacement, start)
          )
            continue;
          matches.set(version[field], current[field]);
          break;
        }
      }
    }
  }
  return [...matches];
}
