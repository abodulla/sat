import { NextResponse, type NextRequest } from "next/server";
import { fail } from "@/lib/http";
import {
  claimAttempt,
  googleAccountMatches,
  googleCookie,
  googleIdentity,
  googleProvider,
} from "@/lib/server/auth/google";
import { hashToken } from "@/lib/server/auth/credentials";
import { loggedInAccount } from "@/lib/server/auth/sessions";
import { signInAccount } from "@/lib/server/auth/service";
import { requestAddress } from "@/lib/server/request-address";
import {
  kvCompareAndSet,
  kvGet,
  rateLimited,
  storage,
} from "@/lib/server/storage";
import type { Account } from "@/lib/server/auth/accounts";

export async function GET(req: NextRequest) {
  const provider = googleProvider(process.env);
  if (
    !provider ||
    req.headers.get("host") !== new URL(provider.origin).host ||
    req.nextUrl.protocol !== "https:"
  )
    return fail("Google sign-in unavailable.", 403);
  let linking = false;
  function finish(ok = false) {
    const path = linking
      ? "/?view=settings&google=" + (ok ? "linked" : "failed")
      : ok
        ? "/"
        : "/?entry=login&google=failed";
    const response = NextResponse.redirect(
      new URL(path, provider!.origin),
      303,
    );
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(googleCookie, "", {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 0,
    });
    return response;
  }
  try {
    if (
      await rateLimited(
        "google-callback:" + hashToken(requestAddress(req)),
        30,
        900,
      )
    )
      return finish();
    const params = req.nextUrl.searchParams;
    const attempt = await claimAttempt(
      storage,
      req.cookies.get(googleCookie)?.value ?? "",
      params,
    );
    if (!attempt) return finish();
    linking = Boolean(attempt.proof);
    const identity = await googleIdentity(provider, attempt, params);
    const actor = await loggedInAccount();
    const session = actor && {
      accountId: actor.id,
      version: actor.sessionVersion ?? 0,
      sessionHash: hashToken(req.cookies.get("sat_session_next")!.value),
    };
    const id = await kvGet<string>("email:" + hashToken(identity.email));
    const account = id ? await kvGet<Account>("user:" + id) : null;
    if (!googleAccountMatches(account, identity, attempt.proof, session))
      return finish();
    if (linking) {
      if (
        !(await kvCompareAndSet("user:" + account.id, account, {
          ...account,
          googleSubject: identity.subject,
        }))
      )
        return finish();
    } else {
      await signInAccount(account);
    }
    return finish(true);
  } catch {
    return finish();
  }
}
