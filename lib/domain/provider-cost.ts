export const services = ["tutor", "agent", "coach", "drafts"] as const;
export type ModelService = (typeof services)[number];
export type UsageTotal = {
  responses: number;
  reported: number;
  priced: number;
  input: number;
  cached: number;
  output: number;
  estimatedUsd: number;
};
export type UsageLedger = Partial<Record<ModelService, UsageTotal>>;
export type CostReport = {
  from: string;
  through: string;
  services: UsageLedger;
};
export function emptyUsage(): UsageTotal {
  return {
    responses: 0,
    reported: 0,
    priced: 0,
    input: 0,
    cached: 0,
    output: 0,
    estimatedUsd: 0,
  };
}
const count = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const rate = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0;
const record = (x: unknown): x is Record<string, unknown> =>
  x !== null && typeof x === "object" && !Array.isArray(x);

/** OpenAI-compatible completion usage. An absent rate or unreported counter
 * never qualifies as a priced response. Rates are USD per million tokens. */
export function reportedCost(
  payload: unknown,
  model: string,
  priceList?: string,
): UsageTotal {
  const result = emptyUsage();
  result.responses = 1;
  if (!record(payload) || !record(payload.usage)) return result;
  const meta = payload.usage;
  const input = meta.prompt_tokens,
    output = meta.completion_tokens;
  const details = meta.prompt_tokens_details;
  const cached =
    record(details) && "cached_tokens" in details ? details.cached_tokens : 0;
  if (!count(input) || !count(output) || !count(cached) || cached > input)
    return result;
  Object.assign(result, { reported: 1, input, output, cached });
  if (!priceList) return result;
  try {
    const rates: unknown = JSON.parse(priceList);
    if (!record(rates) || !Object.hasOwn(rates, model)) return result;
    const row = rates[model];
    if (!record(row) || !rate(row.input) || !rate(row.output)) return result;
    const cacheRate = cached ? row.cached : 0;
    if (!rate(cacheRate)) return result;
    const price =
      ((input - cached) * row.input +
        cached * cacheRate +
        output * row.output) /
      1_000_000;
    if (Number.isFinite(price))
      Object.assign(result, { priced: 1, estimatedUsd: price });
  } catch {
    /* An invalid operator price table leaves usage unpriced. */
  }
  return result;
}

export function addUsage(
  previous: UsageTotal | undefined,
  added: UsageTotal,
): UsageTotal {
  const total = emptyUsage();
  for (const field of Object.keys(total) as (keyof UsageTotal)[]) {
    const value = (previous?.[field] ?? 0) + added[field];
    if (!(field === "estimatedUsd" ? rate(value) : count(value)))
      throw Error("Invalid provider totals.");
    total[field] = value;
  }
  if (
    total.cached > total.input ||
    total.priced > total.reported ||
    total.reported > total.responses
  )
    throw Error("Inconsistent provider totals.");
  return total;
}
