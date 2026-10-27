import { NextRequest } from "next/server";
import { calculateScoreScenario } from "@/lib/domain/score-planner";
import { body, fail, json, sameOrigin } from "@/lib/http";

/** Stateless calculation: no account data is read, stored or changed. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const input = await body(req, 2048);
    return json(calculateScoreScenario(input));
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Invalid scores.");
  }
}
