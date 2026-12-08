import { NextRequest } from "next/server";
import { loggedInAccount } from "@/lib/cloud";
import { isPrimaryAdminId } from "@/lib/domain/admin-access";
import { accountContextConflict, fail, json, sameOrigin } from "@/lib/http";
import { configuredMailbox } from "@/lib/server/auth/configured-mailbox";
import { emailRequestContext, resolveEmailConfiguration } from "@/lib/server/auth/email-policy";
import { emailDeliveryForRequest, sendConfiguredEmail } from "@/lib/server/auth/email-provider";
import { cloudEnabled, cloudProvider, checkStorage, rateLimited } from "@/lib/server/storage";
import { studyAgentProvider } from "@/lib/server/study-agent";
import { tutorChatProvider } from "@/lib/domain/ai-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports provider configuration and a storage reachability check, never secret values. */
export async function GET(req: NextRequest) {
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin") return fail("Administrator access required.", 403);

    let storageReachable = false;
    if (cloudEnabled) {
      try {
        storageReachable = await checkStorage();
      } catch {
        storageReachable = false;
      }
    }

    const emailDelivery = emailDeliveryForRequest(emailRequestContext(req));
    const aiConfigured = Boolean(studyAgentProvider());

    return json({
      checkedAt: new Date().toISOString(),
      services: {
        accountStorage: {
          configured: cloudEnabled,
          provider: cloudProvider,
          reachable: storageReachable,
        },
        aiStudyAgent: {
          configured: aiConfigured,
          runtimeAvailability: "not-probed",
        },
        aiTutor: {
          configured: Boolean(tutorChatProvider(process.env)),
          runtimeAvailability: "not-probed",
        },
        passwordRecoveryEmail: {
          configured: emailDelivery !== "unavailable",
          provider: emailDelivery === "resend" ? "Resend" : emailDelivery === "local-outbox" ? "Local mailbox" : "Unavailable",
          mode: emailDelivery,
          deliveryStatus: "not-probed",
          canSendTest: emailDelivery === "resend" &&
            Boolean(configuredMailbox(process.env.SAT_EMAIL_TEST_RECIPIENT)) &&
            isPrimaryAdminId(actor.id, process.env.SAT_ADMIN_ACCOUNT_IDS, process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID),
        },
        customerSupport: { configured: Boolean(configuredMailbox(process.env.SAT_SUPPORT_EMAIL)) },
      },
      limitations: [
        "A configured credential does not prove that a third-party request will succeed or that usage quota remains.",
        "AI and email providers are not contacted by this read-only status endpoint.",
        "No API keys, tokens, sender addresses, or other secret values are returned.",
      ],
    });
  } catch {
    return fail("Integration status is temporarily unavailable.", 503);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail("Request verification failed.", 403);
  try {
    const actor = await loggedInAccount();
    if (!actor) return fail("Sign in to access administration.", 401);
    if (actor.role !== "admin" ||
      !isPrimaryAdminId(actor.id, process.env.SAT_ADMIN_ACCOUNT_IDS, process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID))
      return fail("Only the primary administrator can send a delivery test.", 403);
    const conflict = accountContextConflict(req, actor.id);
    if (conflict) return conflict;

    const recipient = configuredMailbox(process.env.SAT_EMAIL_TEST_RECIPIENT);
    if (!recipient) return fail("An authorized test inbox must be configured.", 503);
    const provider = resolveEmailConfiguration(process.env, cloudProvider, emailRequestContext(req));
    if (provider.delivery !== "resend") return fail("Resend must be configured for a delivery test.", 503);
    if (await rateLimited("admin-email-delivery-test", 3, 3600))
      return fail("Delivery test limit reached. Try again later.", 429);

    const message = "SAT Studio sent this message to verify transactional email delivery. Receiving it confirms that this mailbox can receive mail from this sender.";
    await sendConfiguredEmail(provider, {
      to: recipient,
      subject: "SAT Studio email delivery test",
      text: message,
      html: `<p>${message}</p>`,
    }, "delivery-test");
    return json({ accepted: true });
  } catch {
    return fail("Resend could not accept the delivery test. Check the email configuration and provider logs.", 503);
  }
}
