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

// Aggregate only. Diagram markup is compared as data and is never rendered.
export function duplicateAudit(pools: Record<Pool, readonly Item[]>) {
  const exact = new Set<string>(),
    numbered = new Set<string>(),
    diagrams = new Set<string>();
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
        if (diagrams.has(diagram)) result.reusedDiagrams++;
        diagrams.add(diagram);
      }
      if (exact.has(text)) result.exact++;
      else if (numbered.has(shape)) result.numericVariants++;
      if (pool === "protected")
        for (const token of tokens) protectedTokens.add(token);
      else if (tokens.some((token) => protectedTokens.has(token)))
        result.protectedOverlap++;
      exact.add(text);
      numbered.add(shape);
    }
  }
  return result;
}
