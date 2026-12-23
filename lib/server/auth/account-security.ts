import "server-only";
import { randomBytes } from "node:crypto";
import type { Account } from "./accounts";
import { checkPassword, hashToken, makePasswordHash } from "./credentials";
import { configuredEmailProvider, sendConfiguredEmail } from "./email-provider";
import type { EmailRequestContext } from "./email-policy";
import {
  kvCompareAndSet,
  kvGet,
  kvSet,
  kvSetNX,
  rateLimited,
} from "../storage";
import { reject } from "../errors";

const emailKey = (email: string) => "email:" + hashToken(email);
const conflict = "Your account changed. Reload and try again.";

// One active challenge per account, bound to this credential generation and
// destination. Sending another code supersedes the old one.
function proof(account: Account, email: string, code: string) {
  return hashToken(
    JSON.stringify([account.id, account.sessionVersion ?? 0, email, code]),
  );
}

export async function changeCredentials(
  actor: Account,
  input: Record<string, unknown>,
  context: EmailRequestContext,
) {
  const { action, password, newPassword, code } = input;
  if (await rateLimited("credential-check:" + actor.id, 12, 900))
    reject("Too many attempts. Try again in 15 minutes.", 429);
  if (
    typeof password !== "string" ||
    password.length > 128 ||
    !(await checkPassword(password, actor.passwordHash))
  )
    reject("Check your current password and try again.", 403);

  // The session's role is resolved dynamically. Never write it back over the
  // persisted account or replace another session's more recent changes.
  const key = "user:" + actor.id;
  const account = await kvGet<Account>(key);
  if (
    !account ||
    account.suspended ||
    account.deletedAt ||
    account.passwordHash !== actor.passwordHash ||
    account.sessionVersion !== actor.sessionVersion
  )
    reject(conflict, 409);
  const sessionVersion = (account.sessionVersion ?? 0) + 1;

  if (action === "password") {
    if (
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128 ||
      newPassword === password
    )
      reject("Choose a different password with 8–128 characters.");
    const passwordHash = await makePasswordHash(newPassword);
    if (
      !(await kvCompareAndSet(key, account, {
        ...account,
        passwordHash,
        sessionVersion,
      }))
    )
      reject(conflict, 409);
    return { signedOut: true };
  }

  if (action !== "send" && action !== "email")
    reject("Choose a security action.");
  if (account.googleSubject)
    reject("Disconnect Google before changing your email.", 409);
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (
    email.length > 180 ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
    email === account.email
  )
    reject("Enter a different valid email address.");
  const challenge = "email-change:" + actor.id;
  if (action === "send") {
    if (
      (await rateLimited("email-change-send:" + actor.id, 4, 3600)) ||
      (await rateLimited("email-change-to:" + hashToken(email), 5, 3600))
    )
      reject("Too many codes requested. Try again in an hour.", 429);
    const provider = configuredEmailProvider("verification", context);
    const value = randomBytes(8).toString("hex");
    const text =
      "Your SAT Studio email change code is " +
      value +
      ". Enter it in Settings within 15 minutes. Never share it. If you did not request this, ignore this message.";
    await kvSet(challenge, proof(account, email, value), 900);
    await sendConfiguredEmail(
      provider,
      {
        to: email,
        subject: "Confirm your SAT Studio email change",
        text,
        html: "<p>" + text + "</p>",
      },
      "verification",
    );
    return { emailDelivery: provider.delivery };
  }

  if (
    typeof code !== "string" ||
    !/^[a-f0-9]{16}$/.test(code) ||
    (await kvGet(challenge)) !== proof(account, email, code)
  )
    reject("Enter the latest code for this address or request another one.");

  // Claim only after mailbox proof. Only the conditional account write makes
  // the address usable. A reservation alone never authenticates its owner.
  const claim = emailKey(email);
  if (!(await kvSetNX(claim, account.id)))
    reject("This address is unavailable. Choose another email.", 409);
  const next = {
    ...account,
    email,
    emailVerifiedAt: new Date().toISOString(),
    emailVerificationRequired: false,
    sessionVersion,
  };
  const saved = await kvCompareAndSet(key, account, next).catch(
    async (error) => {
      const latest = await kvGet<Account>(key);
      if (latest?.email === email && latest.sessionVersion === sessionVersion)
        return true;
      if (!latest || latest.email === email) throw error;
      return false;
    },
  );
  // Expire only this account's mapping. Never unconditionally delete a
  // reservation which a concurrent registration could have replaced.
  const retired = saved ? emailKey(account.email) : claim;
  await kvCompareAndSet(retired, account.id, "", 1).catch(() => {
    console.warn("Retired account email reservation needs reconciliation.");
  });
  if (!saved) reject(conflict, 409);
  return { signedOut: true };
}
