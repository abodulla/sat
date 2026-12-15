import type { NextRequest } from "next/server";
import { randomBytes } from "node:crypto";
import { body, fail, json, sameOrigin } from "@/lib/http";
import {
  attemptKey,
  authorize,
  googleCookie,
  googleProvider,
  googleTTL,
  type LinkProof,
} from "@/lib/server/auth/google";
import { checkPassword, hashToken } from "@/lib/server/auth/credentials";
import { establishSession, loggedInAccount } from "@/lib/server/auth/sessions";
import { requestAddress } from "@/lib/server/request-address";
import {
  cloudEnabled,
  kvCompareAndSet,
  kvGet,
  kvSetNX,
  rateLimited,
} from "@/lib/server/storage";
import type { Account } from "@/lib/server/auth/accounts";

export async function POST(req: NextRequest) {
  const provider = googleProvider(process.env);
  if (!provider || !cloudEnabled)
    return fail("Google sign-in is unavailable.", 503);
  if (!sameOrigin(req) || req.headers.get("origin") !== provider.origin)
    return fail("Request verification failed.", 403);
  try {
    if (
      await rateLimited(
        "google-start:" + hashToken(requestAddress(req)),
        15,
        900,
      )
    )
      return fail("Too many attempts. Try again later.", 429);
    const input = await body(req, 1024).catch(() => null);
    if (
      !input ||
      !["login", "link", "unlink"].includes(String(input.intent)) ||
      typeof input.intent !== "string"
    )
      return fail("Choose a sign-in action.");
    const actor = await loggedInAccount();
    let proof: LinkProof | null = null;
    if (input.intent !== "login") {
      if (!actor) return fail("Sign in again to manage Google access.", 401);
      if (req.headers.get("x-sat-account") !== actor.id)
        return fail("Reopen your account.", 409);
      if (await rateLimited("google-link:" + actor.id, 6, 900))
        return fail("Try again later.", 429);
      if (
        !actor.emailVerifiedAt ||
        actor.emailVerificationRequired ||
        typeof input.password !== "string" ||
        input.password.length > 128 ||
        !(await checkPassword(input.password, actor.passwordHash))
      )
        return fail(
          "Confirm your current password and verified email first.",
          403,
        );
      proof = {
        accountId: actor.id,
        version: actor.sessionVersion ?? 0,
        sessionHash: hashToken(req.cookies.get("sat_session_next")!.value),
      };
      if (input.intent === "unlink") {
        const current = await kvGet<Account>("user:" + actor.id);
        if (
          !current?.googleSubject ||
          (current.sessionVersion ?? 0) !== proof.version
        )
          return fail("Account changed. Refresh and try again.", 409);
        const next = { ...current, sessionVersion: proof.version + 1 };
        delete next.googleSubject;
        if (!(await kvCompareAndSet("user:" + actor.id, current, next)))
          return fail("Account changed. Refresh and try again.", 409);
        await establishSession(actor.id, next.sessionVersion);
        return json({ ok: true });
      }
      if (actor.googleSubject)
        return fail("Disconnect Google before changing accounts.", 409);
    } else if (actor) return fail("Sign out before changing accounts.", 409);
    const handle = randomBytes(32).toString("base64url");
    const { attempt, url } = await authorize(provider, proof);
    if (!(await kvSetNX(attemptKey(handle), attempt, googleTTL)))
      return fail("Try again.", 409);
    const response = json({ url });
    response.cookies.set(googleCookie, handle, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: googleTTL,
    });
    return response;
  } catch {
    return fail("Google sign-in is temporarily unavailable. Try again.", 503);
  }
}
