import "server-only";
import { after } from "next/server";
import { cloudProvider } from "../storage";
import { ApplicationError } from "../errors";
import type { EmailDeliveryMode } from "../../domain/auth-email";
import {
  emailDeliveryMode,
  EmailConfigurationError,
  resolveEmailConfiguration,
  type EmailConfiguration,
  type EmailRequestContext,
} from "./email-policy";
import { sendConfiguredEmail as transport } from "./email-transport";
import { recordHealth } from "../service-monitoring";

export async function sendConfiguredEmail(...args: Parameters<typeof transport>) {
  try {
    await transport(...args);
  } catch (error) {
    await recordHealth("email", false);
    throw error;
  }
  await recordHealth("email", true);
}

export function emailDeliveryForRequest(
  context?: EmailRequestContext,
): EmailDeliveryMode {
  return emailDeliveryMode(process.env, cloudProvider, context);
}

export function configuredEmailProvider(
  purpose: "verification" | "password-reset",
  context?: EmailRequestContext,
): EmailConfiguration {
  try {
    return resolveEmailConfiguration(process.env, cloudProvider, context);
  } catch (error) {
    if (
      error instanceof EmailConfigurationError &&
      error.reason === "not-configured"
    )
      throw new ApplicationError(
        purpose === "verification"
          ? "Email verification is not configured. Please contact the platform administrator."
          : "Password reset email has not been configured. Please contact the platform administrator.",
        503,
      );
    throw new ApplicationError(
      purpose === "verification"
        ? "Email verification is temporarily unavailable."
        : "Password recovery is temporarily unavailable.",
      503,
    );
  }
}

// Keep provider latency and address-specific delivery failures out of public
// responses. Local development still writes its private outbox before returning.
export async function accountMail(
  delivery: EmailDeliveryMode,
  task: () => Promise<void>,
) {
  if (delivery === "local-outbox") return task();
  after(async () => {
    try {
      await task();
    } catch {
      console.warn("Account email processing failed.");
    }
  });
}
