import {
  deliverEmail,
  EmailDeliveryError,
  type EmailMessage,
  type EmailPurpose,
} from "./email-delivery.ts";
import type { EmailConfiguration } from "./email-policy.ts";
import { writeLocalMail } from "./local-mail.ts";

export async function sendConfiguredEmail(
  provider: EmailConfiguration,
  message: EmailMessage,
  purpose: EmailPurpose,
  dependencies: {
    fetcher?: typeof fetch;
    warn?: NonNullable<Parameters<typeof deliverEmail>[3]>["warn"];
    writeLocal?: typeof writeLocalMail;
  } = {},
): Promise<void> {
  if (provider.delivery === "local-outbox") {
    // Invitation callers promise real email delivery and have no local mode UI.
    if (purpose === "invitation") throw new EmailDeliveryError();
    await (dependencies.writeLocal ?? writeLocalMail)(
      provider.from,
      message,
      purpose,
    );
    return;
  }
  // A provider rejection or timeout never falls back to local delivery.
  await deliverEmail(provider, message, purpose, dependencies);
}
