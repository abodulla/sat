import "server-only";
import { randomBytes } from "node:crypto";
import { kvCompareAndSet, kvDel, kvGet, kvSet, rateLimited } from "../storage";
import { hashToken } from "./credentials";
import type { Account } from "./accounts";
import { ApplicationError } from "../errors";
import { configuredEmailProvider, sendConfiguredEmail } from "./email-provider";
import type { EmailRequestContext } from "./email-policy";

const VERIFY_TTL_SECONDS = 60 * 60 * 24;
type VerificationRecord = {
  userId: string;
  emailHash: string;
  consumed: boolean;
};
const verificationKey = (token: string) => "auth-verify:" + hashToken(token);

function providerConfig(context?: EmailRequestContext) {
  return configuredEmailProvider("verification", context);
}

export function assertEmailVerificationConfigured(
  context?: EmailRequestContext,
) {
  return providerConfig(context).delivery;
}

async function deliverVerification(
  account: Account,
  ip: string,
  provider: ReturnType<typeof providerConfig>,
) {
  if (
    (await rateLimited("verify-ip:" + hashToken(ip), 8, 3600)) ||
    (await rateLimited("verify-address:" + hashToken(account.email), 3, 3600))
  )
    throw new ApplicationError(
      "Too many verification emails. Try again later.",
      429,
    );
  const token = randomBytes(32).toString("base64url");
  const key = verificationKey(token);
  const record: VerificationRecord = {
    userId: account.id,
    emailHash: hashToken(account.email),
    consumed: false,
  };
  await kvSet(key, record, VERIFY_TTL_SECONDS);
  const link = new URL("/", provider.origin);
  link.searchParams.set("entry", "verify");
  link.hash = new URLSearchParams({ token }).toString();
  try {
    await sendConfiguredEmail(
      provider,
      {
        to: account.email,
        subject: "Verify your SAT Studio email",
        html: `<p>Confirm that this email belongs to your SAT Studio account.</p>
          <p><a href="${link.toString().replaceAll("&", "&amp;")}">Verify email address</a></p>
          <p>This one-time link expires in 24 hours. If you did not create this account, ignore this message.</p>`,
        text: `Confirm your SAT Studio email address: ${link.toString()}
This one-time link expires in 24 hours. If you did not create this account, ignore this message.`,
      },
      "verification",
    );
  } catch {
    await kvDel(key);
    throw new ApplicationError(
      "Your account was created, but we couldn't deliver the verification email. Try resending the link.",
      503,
    );
  }
}

export async function sendVerificationEmail(
  account: Account,
  ip: string,
  context?: EmailRequestContext,
) {
  await deliverVerification(account, ip, providerConfig(context));
}

export async function resendEmailVerification(
  emailInput: unknown,
  ip: string,
  context?: EmailRequestContext,
) {
  const email = String(emailInput ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180)
    throw new ApplicationError("Enter a valid email address.", 400);
  const provider = providerConfig(context);
  if (
    (await rateLimited("verify-resend-ip:" + hashToken(ip), 8, 3600)) ||
    (await rateLimited("verify-resend-address:" + hashToken(email), 3, 3600))
  )
    throw new ApplicationError(
      "Too many verification requests. Try again later.",
      429,
    );
  const id = await kvGet<string>("email:" + hashToken(email));
  const account = id ? await kvGet<Account>("user:" + id) : null;
  if (account?.emailVerificationRequired && !account.emailVerifiedAt) {
    // The generic response is identical for unknown, already-verified and
    // pending accounts, so this endpoint cannot be used for email discovery.
    try {
      await deliverVerification(account, ip, provider);
    } catch (error) {
      if (error instanceof ApplicationError && error.status === 429)
        throw error;
      throw error;
    }
  }
  return {
    ok: true,
    emailDelivery: provider.delivery,
    message:
      provider.delivery === "local-outbox"
        ? "If your account needs verification, a one-time link has been saved to the local development mailbox. Run npm run mail:local to read it. No email was sent."
        : "If your account needs verification, a new one-time link has been sent.",
  };
}

export async function confirmEmailVerification(
  tokenInput: unknown,
  ip: string,
) {
  const token = String(tokenInput ?? "");
  if (!/^[A-Za-z0-9_-]{40,100}$/.test(token))
    throw new ApplicationError(
      "This verification link is invalid or expired. Request another.",
      400,
    );
  if (await rateLimited("verify-confirm-ip:" + hashToken(ip), 20, 3600))
    throw new ApplicationError(
      "Too many verification attempts. Try again later.",
      429,
    );
  const key = verificationKey(token);
  const record = await kvGet<VerificationRecord>(key);
  if (!record || record.consumed)
    throw new ApplicationError(
      "This verification link is invalid or expired. Request another.",
      400,
    );
  const account = await kvGet<Account>("user:" + record.userId);
  if (!account || hashToken(account.email) !== record.emailHash)
    throw new ApplicationError(
      "This verification link is invalid or expired. Request another.",
      400,
    );
  const claimed = await kvCompareAndSet(
    key,
    record,
    { ...record, consumed: true },
    VERIFY_TTL_SECONDS,
  );
  if (!claimed)
    throw new ApplicationError(
      "This verification link has already been used.",
      409,
    );
  const next: Account = {
    ...account,
    emailVerificationRequired: false,
    emailVerifiedAt: new Date().toISOString(),
  };
  if (!(await kvCompareAndSet("user:" + account.id, account, next))) {
    const latest = await kvGet<Account>("user:" + account.id);
    if (!latest?.emailVerifiedAt)
      throw new ApplicationError(
        "Your account changed during verification. Request a new link.",
        409,
      );
  }
  return {
    ok: true,
    message: "Your email address has been verified. You can now sign in.",
  };
}

/** Deliver a transactional message using the same configured provider. */
export function platformLoginUrl() {
  const provider = providerConfig();
  const link = new URL("/", provider.origin);
  link.searchParams.set("entry", "login");
  return link.toString();
}

export async function sendPlatformEmail(
  input: {
    to: unknown;
    subject: string;
    text: string;
    html: string;
  },
  ip: string,
) {
  const to = String(input.to ?? "")
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 180)
    throw new ApplicationError("Invalid email recipient.", 400);
  const provider = providerConfig();
  if (
    (await rateLimited("platform-mail-ip:" + hashToken(ip), 30, 3600)) ||
    (await rateLimited("platform-mail-address:" + hashToken(to), 5, 3600))
  )
    throw new ApplicationError("Email delivery is rate limited.", 429);
  try {
    await sendConfiguredEmail(
      provider,
      {
        to,
        subject: input.subject,
        text: input.text,
        html: input.html,
      },
      "invitation",
    );
  } catch {
    throw new ApplicationError("Email delivery failed.", 503);
  }
}
