import "server-only";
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
export { sendConfiguredEmail } from "./email-transport";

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
