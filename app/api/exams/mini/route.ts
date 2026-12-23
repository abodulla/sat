import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { accountContextConflict, fail, json } from "@/lib/http";
import { catalogExclusions } from "@/lib/server/catalog-review";
import {
  entitlementFailure,
  requireFeature,
} from "@/lib/server/entitlements/http";
import { miniExamPreviews } from "@/lib/server/mini-exams";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const user = await loggedInAccount();
    if (!user) return fail("Sign in to preview a mini exam.", 401);
    const conflict = accountContextConflict(req, user.id);
    if (conflict) return conflict;
    if (user.role !== "student") return fail("Student access required.", 403);
    await requireFeature(user, "practice.sets");
    return json({
      previews: await miniExamPreviews(user.id, await catalogExclusions()),
    });
  } catch (error) {
    return (
      entitlementFailure(error) ??
      fail("Mini exams are temporarily unavailable.", 503)
    );
  }
}
