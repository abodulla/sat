import { validScore, validTarget } from "./scores.ts";

/**
 * A transparent arithmetic planning tool. Scenarios are entered by students
 * and are NOT predictions, scaled exam conversions, or official SAT results.
 */
export interface ScoreScenario {
  baseline: { rw: number; math: number; total: number };
  planned: { rw: number; math: number; total: number };
  target: number;
  changes: { rw: number; math: number; total: number };
  baselineGap: number;
  plannedGap: number;
  reachesTarget: boolean;
}

export function calculateScoreScenario(input: unknown): ScoreScenario {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Provide your scores and target.");
  const raw = input as Record<string, unknown>;
  // Require numbers, never coerce an empty field, numeric string, or null to 0.
  const { baselineRW, baselineMath, plannedRW, plannedMath, target } = raw;
  if (
    typeof baselineRW !== "number" ||
    typeof baselineMath !== "number" ||
    typeof plannedRW !== "number" ||
    typeof plannedMath !== "number" ||
    typeof target !== "number" ||
    !validScore(baselineRW) ||
    !validScore(baselineMath) ||
    !validScore(plannedRW) ||
    !validScore(plannedMath) ||
    !validTarget(target)
  )
    throw Error("Use section scores from 200 to 800 and a target from 400 to 1600, all in 10-point increments.");

  const baselineTotal = baselineRW + baselineMath;
  const plannedTotal = plannedRW + plannedMath;
  return {
    baseline: { rw: baselineRW, math: baselineMath, total: baselineTotal },
    planned: { rw: plannedRW, math: plannedMath, total: plannedTotal },
    target,
    changes: {
      rw: plannedRW - baselineRW,
      math: plannedMath - baselineMath,
      total: plannedTotal - baselineTotal,
    },
    baselineGap: Math.max(0, target - baselineTotal),
    plannedGap: Math.max(0, target - plannedTotal),
    reachesTarget: plannedTotal >= target,
  };
}
