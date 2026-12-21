/** Shared numeric input grammar. No private answer bank in this client-safe module. */
export function parseMathResponse(input: unknown): number | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const value = input.trim();
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  let result: number;
  if (decimal.test(value)) result = Number(value);
  else {
    const fraction = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(value);
    if (!fraction) return null;
    const denominator = Number(fraction[2]);
    if (denominator === 0) return null;
    result = Number(fraction[1]) / denominator;
  }
  return Number.isFinite(result) && Math.abs(result) <= 1_000_000
    ? result
    : null;
}
