import "server-only";
import {
  addOutcome,
  type Outcome,
  type Outcomes,
} from "../domain/admin-quality.ts";
import {
  addUsage,
  reportedCost,
  services,
  type CostReport,
  type ModelService,
  type UsageLedger,
} from "../domain/provider-cost.ts";
import { retryAtomicUpdate } from "../domain/atomic-update.ts";
import { kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { recordHealth, logServiceWarning } from "./service-monitoring";
const ttl = 31 * 86400;
const day = (ago: number, now: number) =>
  new Date(now - ago * 86400000).toISOString().slice(0, 10);
const key = (date: string) => "ai-usage:v1:" + date;

/** Aggregate successful HTTP responses, including intermediate tool rounds.
 * Never write prompts, account IDs, generated text, or provider credentials.
 * Operational estimates are independent of student entitlement accounting. */
export async function recordUsage(
  service: ModelService,
  model: string,
  body: unknown,
) {
  try {
    const bucket = key(day(0, Date.now()));
    const delta = reportedCost(body, model, process.env.SAT_AI_USD_PER_MILLION);
    await retryAtomicUpdate<UsageLedger, void>(
      () => kvGet<UsageLedger>(bucket),
      (old) => ({
        result: undefined,
        next: { ...old, [service]: addUsage(old?.[service], delta) },
      }),
      (old, next) =>
        old === null
          ? kvSetNX(bucket, next, ttl)
          : kvCompareAndSet(bucket, old, next, ttl),
    );
  } catch {
    logServiceWarning("provider-count-unavailable");
  }
}
export async function providerReport(now = Date.now()): Promise<CostReport> {
  const dates = Array.from({ length: 7 }, (_, i) => day(6 - i, now));
  const rows = await Promise.all(
    dates.map((date) => kvGet<UsageLedger>(key(date))),
  );
  const totals: UsageLedger = {};
  for (const row of rows)
    for (const service of services) {
      const usage = row?.[service];
      if (usage) totals[service] = addUsage(totals[service], usage);
    }
  return { from: dates[0], through: dates[6], services: totals };
}

/** Only completed days are stable during generation. No prices or spend go
 * back to the model when an administrator requests an efficiency review. */
export async function efficiencyFacts() {
  const report = await providerReport(Date.now() - 86400000);
  return {
    from: report.from,
    through: report.through,
    counts: services.flatMap((service) => {
      const data = report.services[service];
      if (!data) return [];
      const { responses, reported, input, output, cached } = data;
      return [{ service, responses, reported, input, output, cached }];
    }),
  };
}

// Aggregate learner outcomes separately from provider HTTP responses. No
// prompts, generated text, request IDs or account IDs enter this ledger.
export async function recordOutcome(service: ModelService, outcome: Outcome) {
  try {
    if (outcome === "delivered" || outcome === "unavailable")
      await recordHealth("ai", outcome === "delivered");
    const bucket = "ai-outcomes:v1:" + day(0, Date.now());
    await retryAtomicUpdate<Outcomes, void>(
      () => kvGet<Outcomes>(bucket),
      (old) => ({
        next: addOutcome(old ?? {}, service, outcome),
        result: undefined,
      }),
      (old, next) =>
        old
          ? kvCompareAndSet(bucket, old, next, ttl)
          : kvSetNX(bucket, next, ttl),
    );
  } catch {
    logServiceWarning("provider-count-unavailable");
  }
}
