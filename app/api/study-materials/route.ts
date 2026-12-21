import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { catalogExclusions } from "@/lib/server/catalog-review";

export async function GET() {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "student") return fail("Student access required.", 403);
    const holds = await catalogExclusions();
    return json({
      blocked: [...holds].filter((id) =>
        /^(lesson|vocabulary|video):/.test(id),
      ),
    });
  } catch {
    return fail("Study materials are unavailable.", 503);
  }
}
