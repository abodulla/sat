type Item = {
  id: string;
  prompt: string;
  passage?: string;
  diagram?: string;
  figure?: string;
};
type Pool = "practice" | "diagnostic" | "mastery" | "protected";
const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
const variant = (text: string) =>
  text.replace(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu, "#");

export interface DuplicateMatch {
  type: "Identical text" | "Changed numbers" | "Reused diagram";
  left: string;
  right: string;
}
// The default remains aggregate-only. An authorized review can request references,
// never source text or executable diagram markup, through the optional visitor.
export function duplicateAudit(
  pools: Record<Pool, readonly Item[]>,
  visit?: (pair: DuplicateMatch) => void,
) {
  const exact = new Map<string, string>(),
    numbered = new Map<string, string>(),
    diagrams = new Map<string, string>();
  const protectedTokens = new Set<string>();
  const result = {
    exact: 0,
    numericVariants: 0,
    reusedDiagrams: 0,
    protectedOverlap: 0,
  };
  for (const pool of [
    "protected",
    "diagnostic",
    "mastery",
    "practice",
  ] as const) {
    for (const q of pools[pool]) {
      const text = normalize((q.passage ?? "") + " " + q.prompt);
      const shape = variant(text);
      const diagram = normalize(q.diagram || q.figure || "").replace(
        />\s+</g,
        "><",
      );
      const tokens = ["id:" + q.id, "stem:" + shape];
      if (diagram) {
        tokens.push("diagram:" + diagram);
        if (diagrams.has(diagram)) {
          result.reusedDiagrams++;
          visit?.({
            left: diagrams.get(diagram)!,
            right: q.id,
            type: "Reused diagram",
          });
        } else diagrams.set(diagram, q.id);
      }
      if (exact.has(text)) {
        result.exact++;
        visit?.({
          left: exact.get(text)!,
          right: q.id,
          type: "Identical text",
        });
      } else if (numbered.has(shape)) {
        result.numericVariants++;
        visit?.({
          left: numbered.get(shape)!,
          right: q.id,
          type: "Changed numbers",
        });
      }
      if (pool === "protected")
        for (const token of tokens) protectedTokens.add(token);
      else if (tokens.some((token) => protectedTokens.has(token)))
        result.protectedOverlap++;
      if (!exact.has(text)) exact.set(text, q.id);
      if (!numbered.has(shape)) numbered.set(shape, q.id);
    }
  }
  return result;
}

export function reviewCandidate(
  id: string,
  question: {
    prompt: string;
    passage: string;
    diagram?: { points: [number, number][] };
  },
): Item {
  const points = question.diagram?.points;
  // Reversing a polyline produces the same diagram. Its alt text describes it
  // but is not part of the geometry.
  const diagram = points
    ? [JSON.stringify(points), JSON.stringify([...points].reverse())].sort()[0]
    : undefined;
  return { id, prompt: question.prompt, passage: question.passage, diagram };
}
