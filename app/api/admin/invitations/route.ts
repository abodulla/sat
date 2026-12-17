import type { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { body, fail, json, sameOrigin } from "@/lib/http";
import { storage, rateLimited } from "@/lib/server/storage";
import { issueInvitation } from "@/lib/server/auth/invitations";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in required.", 401);
    if (actor.role !== "admin")
      return fail("Administrator access required.", 403);
    if (req.headers.get("x-sat-account") !== actor.id)
      return fail("Reopen your account.", 409);
    const input = await body(req, 1024);
    const email =
      typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const role = input.role;
    if (
      email.length > 180 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof role !== "string" ||
      !["student", "instructor", "parent", "center"].includes(role)
    )
      return fail("Enter a valid email and registration role.", 400);
    if (await rateLimited("invitations:" + actor.id, 50, 3600))
      return fail("Try again later.", 429);
    const { token, expiresAt } = await issueInvitation(
      storage,
      email,
      role,
      actor.id,
    );
    return json({ path: "/?entry=register#invite=" + token, expiresAt });
  } catch {
    return fail("Invitation could not be created.", 503);
  }
}
