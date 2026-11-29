import { loggedInAccount } from "@/lib/cloud";
import { fail, json } from "@/lib/http";
import { cloudEnabled, cloudProvider, checkStorage } from "@/lib/server/storage";
import { studyAgentProvider } from "@/lib/server/study-agent";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reports provider configuration and a storage reachability check, never secret values. */
export async function GET() {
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

    const emailResetConfigured = Boolean(
      process.env.RESEND_API_KEY?.trim() &&
      process.env.SAT_RESET_EMAIL_FROM?.trim() &&
      process.env.SAT_PUBLIC_BASE_URL?.trim()
    );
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
        passwordRecoveryEmail: {
          configured: emailResetConfigured,
          provider: "Resend",
          deliveryStatus: "not-probed",
        },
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
