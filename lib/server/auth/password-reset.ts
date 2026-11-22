import "server-only";

import { randomBytes } from "node:crypto";
import { kvCompareAndSet, kvDel, kvGet, kvSet, rateLimited } from "../storage";
import { hashToken, makePasswordHash } from "./credentials";
import type { Account } from "./accounts";
import { ApplicationError } from "../errors";

/**
 * A reset token is never stored in clear text, logged, or returned via HTTP.
 * One-time redemption is claimed atomically and expires after 15 minutes.
 */
const RESET_TTL_SECONDS = 15 * 60;
type ResetRecord = {
  userId: string;
  sessionVersion: number;
  consumed: boolean;
};

const resetKey = (token: string) => "auth-reset:" + hashToken(token);

function emailProvider() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.SAT_RESET_EMAIL_FROM?.trim();
  const base = process.env.SAT_PUBLIC_BASE_URL?.trim();
  if (!apiKey || !from || !base) {
    throw new ApplicationError(
      "Password reset email has not been configured. Please contact the platform administrator.",
      503,
    );
  }
  let url: URL;
  try {
    url = new URL(base);
    if (url.protocol !== "https:" &&
        !(process.env.NODE_ENV === "development" &&
          url.protocol === "http:" &&
          ["localhost","127.0.0.1"].includes(url.hostname)))
      throw Error("Invalid configured recovery origin.");
    if (url.username || url.password || url.search || url.hash)
      throw Error("Invalid configured recovery origin.");
  } catch {
    throw new ApplicationError("Password recovery is temporarily unavailable.", 503);
  }
  return {apiKey, from, origin: url.origin};
}

async function sendRecoveryMail(email: string, url: string, provider: ReturnType<typeof emailProvider>) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: provider.from,
      to: [email],
      subject: "Reset your SAT Studio password",
      html: `<p>A password reset was requested for your SAT Studio account.</p>
        <p><a href="${url.replaceAll("&","&amp;")}">Reset your password</a></p>
        <p>This link expires in 15 minutes and can only be used once.</p>
        <p>If you did not request this, you can ignore this message.</p>`,
      text: `A password reset was requested for your SAT Studio account.
Reset your password: ${url}
This link expires in 15 minutes and can only be used once.
If you did not request this, ignore this message.`,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    // Never log response bodies: providers may echo account addresses.
    throw new ApplicationError("We couldn't deliver the recovery email. Try again later.", 503);
  }
}

export async function requestPasswordReset(emailInput: unknown, ip: string) {
  const email = String(emailInput ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180)
    throw new ApplicationError("Enter a valid email address.", 400);
  const provider = emailProvider();
  // IP and account throttles prevent bulk recovery mail. Hash addresses
  // rather than storing their literal values in rate-limit keys.
  if (await rateLimited("reset-ip:"+hashToken(ip), 8, 3600) ||
      await rateLimited("reset-address:"+hashToken(email), 3, 3600))
    throw new ApplicationError("Too many recovery requests. Try again later.", 429);

  const id = await kvGet<string>("email:" + hashToken(email));
  const account = id ? await kvGet<Account>("user:" + id) : null;
  if (account && id) {
    const token = randomBytes(32).toString("base64url");
    const record: ResetRecord = {
      userId: id,
      sessionVersion: account.sessionVersion ?? 0,
      consumed: false,
    };
    await kvSet(resetKey(token), record, RESET_TTL_SECONDS);
    const link = new URL("/", provider.origin);
    link.searchParams.set("entry", "reset");
    // Fragment tokens are not transmitted in the GET URL, so they never
    // appear in normal access logs or upstream request paths.
    link.hash = new URLSearchParams({token}).toString();
    try {
      await sendRecoveryMail(email, link.toString(), provider);
    } catch {
      await kvDel(resetKey(token));
      throw new ApplicationError("We couldn't deliver the recovery email. Try again later.", 503);
    }
  }
  // Always use the same message for known and unknown addresses.
  return {ok:true, message:"If an account exists for that email, a one-time recovery link has been sent."};
}

export async function confirmPasswordReset(tokenInput: unknown, passwordInput: unknown) {
  const token = String(tokenInput ?? "");
  const password = String(passwordInput ?? "");
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token))
    throw new ApplicationError("This reset link is invalid or expired. Request another.", 400);
  if (password.length < 8 || password.length > 128)
    throw new ApplicationError("Password must contain 8–128 characters.", 400);
  const key = resetKey(token);
  const record = await kvGet<ResetRecord>(key);
  if (!record || record.consumed)
    throw new ApplicationError("This reset link is invalid or expired. Request another.", 400);
  const account = await kvGet<Account>("user:" + record.userId);
  if (!account || (account.sessionVersion ?? 0) !== record.sessionVersion)
    throw new ApplicationError("This reset link is invalid or expired. Request another.", 400);

  // Atomically spend the token before changing the password. Two callers
  // cannot redeem the same link and old sessions become invalid afterward.
  const claimed = await kvCompareAndSet(key, record, {...record,consumed:true}, RESET_TTL_SECONDS);
  if (!claimed)
    throw new ApplicationError("This reset link has already been used.", 409);
  const next:Account = {
    ...account,
    passwordHash: makePasswordHash(password),
    sessionVersion: (account.sessionVersion ?? 0) + 1,
  };
  if (!(await kvCompareAndSet("user:"+account.id,account,next)))
    throw new ApplicationError("The account changed. Request a fresh recovery link.", 409);
  return {ok:true};
}
