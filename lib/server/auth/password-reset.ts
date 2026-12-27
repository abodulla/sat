import "server-only";

import { randomBytes } from "node:crypto";
import { kvCompareAndSet, kvDel, kvGet, kvSet, rateLimited } from "../storage";
import { hashToken, makePasswordHash } from "./credentials";
import type { Account } from "./accounts";
import { ApplicationError } from "../errors";
import {
  accountMail,
  configuredEmailProvider,
  sendConfiguredEmail,
} from "./email-provider";
import type { EmailRequestContext } from "./email-policy";

/**
 * Authentication records contain only hashed token keys; bearer tokens are
 * never logged or returned by the API. Development delivery stores the actual
 * message in the private local mailbox, readable only through the owner CLI.
 * Redemption advances the account session version and expires after 15 minutes.
 */
const RESET_TTL_SECONDS = 15 * 60;
type ResetRecord = {
  userId: string;
  sessionVersion: number;
  consumed: boolean;
  adminEntry?:string;
};

const resetKey = (token: string) => "auth-reset:" + hashToken(token);

function emailProvider(context?: EmailRequestContext) {
  return configuredEmailProvider("password-reset", context);
}

async function sendRecoveryMail(
  email: string,
  url: string,
  provider: ReturnType<typeof emailProvider>,
) {
  await sendConfiguredEmail(
    provider,
    {
      to: email,
      subject: "Reset your SAT Studio password",
      html: `<p>A password reset was requested for your SAT Studio account.</p>
        <p><a href="${url.replaceAll("&", "&amp;")}">Reset your password</a></p>
        <p>This link expires in 15 minutes and can only be used once.</p>
        <p>If you did not request this, you can ignore this message.</p>`,
      text: `A password reset was requested for your SAT Studio account.
Reset your password: ${url}
This link expires in 15 minutes and can only be used once.
If you did not request this, ignore this message.`,
    },
    "password-reset",
  );
}

export async function requestPasswordReset(
  emailInput: unknown,
  ip: string,
  context?: EmailRequestContext,
  administrative?:{id:string;entry:string},
) {
  const email = String(emailInput ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180)
    throw new ApplicationError("Enter a valid email address.", 400);
  const provider = emailProvider(context);
  // IP and account throttles prevent bulk recovery mail. Hash addresses
  // rather than storing their literal values in rate-limit keys.
  if (
    (await rateLimited("reset-ip:" + hashToken(ip), 8, 3600)) ||
    (await rateLimited("reset-address:" + hashToken(email), 3, 3600))
  )
    throw new ApplicationError(
      "Too many recovery requests. Try again later.",
      429,
    );

  const send=async () => {
    const id = await kvGet<string>("email:" + hashToken(email));
    const account = id ? await kvGet<Account>("user:" + id) : null;
    if(administrative && (!account||id!==administrative.id||account.suspended||!account.adminAudit?.some(e=>e.id===administrative.entry)))
      throw new ApplicationError("The account changed.",409);
    if (account && id && !account.deletedAt && !account.suspended && account.email===email) {
      const token = randomBytes(32).toString("base64url");
      const record: ResetRecord = {
        userId: id,
        sessionVersion: account.sessionVersion ?? 0,
        consumed: false,adminEntry:administrative?.entry,
      };
      await kvSet(resetKey(token), record, RESET_TTL_SECONDS);
      const link = new URL("/", provider.origin);
      link.searchParams.set("entry", "reset");
      // Fragment tokens are not transmitted in the GET URL, so they never
      // appear in normal access logs or upstream request paths.
      link.hash = new URLSearchParams({ token }).toString();
      try {
        await sendRecoveryMail(email, link.toString(), provider);
      } catch {
        await kvDel(resetKey(token));
        if(administrative)throw new ApplicationError("Recovery email was not delivered.",503);
        console.warn("Recovery email was not delivered.");
      }
    }
  };
  if(administrative)await send();
  else await accountMail(provider.delivery,send);
  // Always use the same message for known and unknown addresses.
  return {
    ok: true,
    emailDelivery: provider.delivery,
    message:
      provider.delivery === "local-outbox"
        ? "If an account exists for that email, a one-time recovery link has been saved to the local development mailbox. Run npm run mail:local to read it. No email was sent."
        : "If the address is registered, check your inbox and spam folder for a recovery link. If it doesn’t arrive, try again later.",
  };
}

export async function confirmPasswordReset(
  tokenInput: unknown,
  passwordInput: unknown,
  ip: string,
) {
  if (await rateLimited("reset-confirm-ip:" + hashToken(ip), 20, 3600))
    throw new ApplicationError(
      "Too many recovery attempts. Try again later.",
      429,
    );
  const token = String(tokenInput ?? "");
  const password = typeof passwordInput === "string" ? passwordInput : "";
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token))
    throw new ApplicationError(
      "This reset link is invalid or expired. Request another.",
      400,
    );
  if (password.length < 8 || password.length > 128)
    throw new ApplicationError("Password must contain 8–128 characters.", 400);
  const key = resetKey(token);
  const invalidLink = () =>
    new ApplicationError(
      "This reset link is invalid or expired. Request another.",
      400,
    );
  let passwordHash: string | undefined;
  for (let attempt = 0; attempt < 8; attempt++) {
    const record = await kvGet<ResetRecord>(key);
    if (!record || record.consumed) throw invalidLink();
    const accountKey = "user:" + record.userId;
    const account = await kvGet<Account>(accountKey);
    if (!account || account.deletedAt || account.suspended ||
        (account.sessionVersion ?? 0) !== record.sessionVersion)
      throw invalidLink();

    passwordHash ??= await makePasswordHash(password);
    // Hashing and retries can straddle the expiry of the storage record.
    if (!(await kvGet<ResetRecord>(key))) throw invalidLink();
    // The account write both redeems every link from this generation and
    // invalidates its sessions. A failed write leaves the link usable.
    if (
      await kvCompareAndSet(accountKey, account, {
        ...account,
        ...(record.adminEntry?{adminAudit:account.adminAudit?.map(e=>e.id===record.adminEntry?{...e,outcome:"Password reset completed"}:e)}:{}),
        passwordHash,
        sessionVersion: record.sessionVersion + 1,
      })
    )
      return { ok: true };
  }
  throw new ApplicationError(
    "The account changed while saving. Try again.",
    409,
  );
}
