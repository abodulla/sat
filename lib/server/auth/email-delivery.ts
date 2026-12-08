export type EmailPurpose = "verification" | "password-reset" | "invitation" | "delivery-test";
type EmailProvider = { apiKey: string; from: string; endpoint: string };
export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};
type EmailDiagnostic = {
  purpose: EmailPurpose;
  providerStatus: number | null;
  providerErrorType: string;
};

// Never copy an arbitrary provider field into logs: error bodies and messages
// can include email addresses, links, API keys, or other request contents.
const providerErrorTypes = new Set([
  "validation_error",
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "invalid_from_address",
  "missing_required_field",
  "rate_limit_exceeded",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "not_found",
  "application_error",
  "internal_server_error",
]);

export class EmailDeliveryError extends Error {
  constructor() {
    super("Email delivery failed.");
    this.name = "EmailDeliveryError";
  }
}

/** Shared transport; configuration and user-facing errors remain with callers. */
export async function deliverEmail(
  provider: EmailProvider,
  message: EmailMessage,
  purpose: EmailPurpose,
  dependencies: {
    fetcher?: typeof fetch;
    warn?: (message: string, diagnostic: EmailDiagnostic) => void;
  } = {},
): Promise<void> {
  let providerStatus: number | null = null;
  let providerErrorType = "network_error";
  try {
    const response = await (dependencies.fetcher ?? fetch)(provider.endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + provider.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: provider.from,
        ...message,
        to: [message.to],
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return;
    providerStatus = response.status;
    providerErrorType = "provider_rejected";
    try {
      const details: unknown = await response.json();
      if (
        details &&
        typeof details === "object" &&
        "name" in details &&
        typeof details.name === "string" &&
        providerErrorTypes.has(details.name)
      )
        providerErrorType = details.name;
    } catch {
      providerErrorType = "unreadable_provider_response";
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "AbortError" || error.name === "TimeoutError")
    )
      providerErrorType = "request_timeout";
  }
  (dependencies.warn ?? console.warn)("Transactional email delivery failed.", {
    purpose,
    providerStatus,
    providerErrorType,
  });
  throw new EmailDeliveryError();
}
