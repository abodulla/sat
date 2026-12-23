import "server-only";
import { randomBytes } from "node:crypto";
import { kvCompareAndSet, kvDel, kvGet, kvSet, rateLimited } from "../storage";
import { hashToken } from "./credentials";
import type { Account } from "./accounts";
import { ApplicationError } from "../errors";
import {
  accountMail,
  configuredEmailProvider,
  sendConfiguredEmail,
} from "./email-provider";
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
  await accountMail(provider.delivery, async () => {
    const id = await kvGet<string>("email:" + hashToken(email));
    const account = id ? await kvGet<Account>("user:" + id) : null;
    if (account?.email === email && account.emailVerificationRequired && !account.emailVerifiedAt) {
      // The generic response is identical for unknown, already-verified and
      // pending accounts, so this endpoint cannot be used for email discovery.
      try {
        await deliverVerification(account, ip, provider);
      } catch {
        // The public request limit above applies equally to all addresses.
        console.warn("Verification resend was not delivered.");
      }
    }
  });
  return {
    ok: true,
    emailDelivery: provider.delivery,
    message:
      provider.delivery === "local-outbox"
        ? "If your account needs verification, a one-time link has been saved to the local development mailbox. Run npm run mail:local to read it. No email was sent."
        : "If your account needs verification, check your inbox and spam folder for a new link. If it doesn’t arrive, try again later.",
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
  const invalidLink = () =>
    new ApplicationError(
      "This verification link is invalid or expired. Request another.",
      400,
    );
  for (let attempt = 0; attempt < 8; attempt++) {
    const record = await kvGet<VerificationRecord>(key);
    if (!record || record.consumed) throw invalidLink();
    const accountKey = "user:" + record.userId;
    const account = await kvGet<Account>(accountKey);
    if (
      !account?.emailVerificationRequired ||
      account.emailVerifiedAt ||
      hashToken(account.email) !== record.emailHash
    )
      throw invalidLink();

    // Claim verification at the account write, so a failed write does not
    // spend the link and concurrent links cannot both verify the account.
    if (
      await kvCompareAndSet(accountKey, account, {
        ...account,
        emailVerificationRequired: false,
        emailVerifiedAt: new Date().toISOString(),
      })
    ) {
      return {
        ok: true,
        message: "Your email address has been verified. You can now sign in.",
      };
    }
  }
  throw new ApplicationError(
    "The account changed during verification. Try again.",
    409,
  );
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
