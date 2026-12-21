import type { EmailDeliveryMode } from "../../domain/auth-email.ts";
import {
  isHostedEnvironment,
  localEmailRuntimeAllowed,
} from "./local-email-runtime.mjs";
export {
  cloudStorageCredentials,
  hostedEnvironmentMarkers,
  isHostedEnvironment,
  localEmailRuntimeAllowed,
} from "./local-email-runtime.mjs";

export type EmailEnvironment = Record<string, string | undefined>;
export type EmailRequestContext = {
  url: string;
  host?: string | null;
  origin?: string | null;
  forwarded?: string | null;
  forwardedHost?: string | null;
  forwardedProto?: string | null;
  forwardedPort?: string | null;
  forwardedFor?: string | null;
  realIp?: string | null;
};

const hasValue = (environment: EmailEnvironment, name: string) =>
  Boolean(environment[name]?.trim());

export type EmailConfiguration =
  | {
      delivery: "resend";
      apiKey: string;
      from: string;
      origin: string;
      endpoint: string;
    }
  | { delivery: "local-outbox"; from: string; origin: string };

export class EmailConfigurationError extends Error {
  readonly reason:
    "not-configured" | "invalid-origin" | "local-request-rejected";
  constructor(reason: EmailConfigurationError["reason"]) {
    super("Transactional email is unavailable.");
    this.name = "EmailConfigurationError";
    this.reason = reason;
  }
}

function loopbackUrl(value: string, originOnly = false): URL {
  if (
    !/^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?(?:\/|$)/i.test(
      value,
    )
  )
    throw new EmailConfigurationError("local-request-rejected");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new EmailConfigurationError("local-request-rejected");
  }
  if (
    url.username ||
    url.password ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    (originOnly && (url.pathname !== "/" || url.search || url.hash))
  )
    throw new EmailConfigurationError("local-request-rejected");
  return url;
}

function effectivePort(url: URL): string {
  return url.port || (url.protocol === "https:" ? "443" : "80");
}

function loopbackAddress(value: string): boolean {
  return ["127.0.0.1", "::1", "::ffff:127.0.0.1", "::ffff:7f00:1"].includes(
    value.toLowerCase(),
  );
}

/** Validate every supplied routing hint; none can opt into local delivery. */
export function localEmailOrigin(
  context: EmailRequestContext | undefined,
): string {
  if (!context?.url || !context.host)
    throw new EmailConfigurationError("local-request-rejected");
  const request = loopbackUrl(context.url);
  if (
    !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[1-9]\d{0,4})?$/i.test(
      context.host,
    )
  )
    throw new EmailConfigurationError("local-request-rejected");
  const host = loopbackUrl(`${request.protocol}//${context.host}`, true);
  // Next may normalize its initial URL to the loopback listening hostname.
  // Only that hostname alias may differ; scheme and port must still match.
  if (effectivePort(host) !== effectivePort(request))
    throw new EmailConfigurationError("local-request-rejected");
  if (
    context.origin &&
    loopbackUrl(context.origin, true).origin !== host.origin
  )
    throw new EmailConfigurationError("local-request-rejected");
  // Next adds matching X-Forwarded-* values for a direct request. It does not
  // add the RFC Forwarded header; reject proxy routing and multi-hop chains.
  if (
    context.forwarded ||
    (context.forwardedHost &&
      context.forwardedHost.toLowerCase() !== context.host.toLowerCase()) ||
    (context.forwardedProto &&
      context.forwardedProto !== request.protocol.slice(0, -1)) ||
    (context.forwardedPort && context.forwardedPort !== effectivePort(host)) ||
    (context.forwardedFor && !loopbackAddress(context.forwardedFor)) ||
    (context.realIp && !loopbackAddress(context.realIp))
  )
    throw new EmailConfigurationError("local-request-rejected");
  return host.origin;
}

export function emailRequestContext(request: {
  url: string;
  headers: { get(name: string): string | null };
}): EmailRequestContext {
  return {
    url: request.url,
    host: request.headers.get("host"),
    origin: request.headers.get("origin"),
    forwarded: request.headers.get("forwarded"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    forwardedProto: request.headers.get("x-forwarded-proto"),
    forwardedPort: request.headers.get("x-forwarded-port"),
    forwardedFor: request.headers.get("x-forwarded-for"),
    realIp: request.headers.get("x-real-ip"),
  };
}

/** Pure policy, shared by configuration checks and delivery. Never contacts a provider. */
export function resolveEmailConfiguration(
  environment: EmailEnvironment,
  storageProvider: string,
  context?: EmailRequestContext,
): EmailConfiguration {
  const apiKey = environment.RESEND_API_KEY?.trim();
  const from = environment.SAT_RESET_EMAIL_FROM?.trim();
  const base = environment.SAT_PUBLIC_BASE_URL?.trim();
  if (apiKey || from) {
    // Partial credentials remain a configuration error, even on localhost.
    if (!apiKey || !from || !base)
      throw new EmailConfigurationError("not-configured");
    let origin: string;
    const fixture =
      environment.SAT_EMAIL_TEST_MODE === "isolated-http-fixture" &&
      !isHostedEnvironment(environment) &&
      Boolean(environment.SAT_EMAIL_FIXTURE_URL);
    if (
      (hasValue(environment, "SAT_EMAIL_TEST_MODE") ||
        hasValue(environment, "SAT_EMAIL_FIXTURE_URL")) &&
      !fixture
    )
      throw new EmailConfigurationError("invalid-origin");
    try {
      const url = new URL(base);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        (url.protocol !== "https:" &&
          !(
            ((environment.NODE_ENV === "development" &&
              !isHostedEnvironment(environment)) ||
              fixture) &&
            url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
          ))
      )
        throw new Error("Invalid origin.");
      origin = url.origin;
    } catch {
      throw new EmailConfigurationError("invalid-origin");
    }
    let endpoint = "https://api.resend.com/emails";
    let token = apiKey;
    if (fixture && environment.SAT_EMAIL_FIXTURE_URL) {
      try {
        const url = new URL(environment.SAT_EMAIL_FIXTURE_URL);
        if (
          url.protocol !== "http:" ||
          url.hostname !== "127.0.0.1" ||
          !url.port ||
          url.username ||
          url.password ||
          url.pathname !== "/emails" ||
          url.search ||
          url.hash
        )
          throw new Error("Invalid fixture.");
        endpoint = url.href;
        token = "isolated-email-fixture-only";
      } catch {
        throw new EmailConfigurationError("invalid-origin");
      }
    }
    return { delivery: "resend", apiKey: token, from, origin, endpoint };
  }
  if (!localEmailRuntimeAllowed(environment, storageProvider))
    throw new EmailConfigurationError("not-configured");
  // Test-only provider switches cannot silently turn into a local success.
  if (
    hasValue(environment, "SAT_EMAIL_TEST_MODE") ||
    hasValue(environment, "SAT_EMAIL_FIXTURE_URL")
  )
    throw new EmailConfigurationError("not-configured");
  const origin = localEmailOrigin(context);
  if (base && loopbackUrl(base, true).origin !== origin)
    throw new EmailConfigurationError("local-request-rejected");
  return {
    delivery: "local-outbox",
    origin,
    from: "SAT Studio local development <local@example.test>",
  };
}

export function emailDeliveryMode(
  environment: EmailEnvironment,
  storageProvider: string,
  context?: EmailRequestContext,
): EmailDeliveryMode {
  try {
    return resolveEmailConfiguration(environment, storageProvider, context)
      .delivery;
  } catch {
    return "unavailable";
  }
}
