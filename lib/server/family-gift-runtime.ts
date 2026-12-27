import {
  isHostedEnvironment,
  localEmailRuntimeAllowed,
} from "./auth/email-policy.ts";
import { paymobConfiguration } from "./billing/paymob.ts";

const loopback = /^http:\/\/127\.0\.0\.1:\d+$/;

/** Only local-file development and the disposable HTTP integration suite
 * may simulate orders, messages or seat allocations. A test merchant on a
 * hosted system is not the test fixture. */
export function isolatedGiftRuntime(
  env: Record<string, string | undefined>,
  provider: string,
) {
  if (
    isHostedEnvironment(env) ||
    env.SAT_STAGING === "1" ||
    env.PAYMOB_MODE === "live"
  )
    return false;
  if (provider === "local-file-dev")
    return localEmailRuntimeAllowed(env, provider);
  const config = paymobConfiguration(env).config;
  return Boolean(
    provider === "redis" &&
    config?.fixtureOrigin &&
    loopback.test(config.publicOrigin) &&
    loopback.test(env.UPSTASH_REDIS_REST_URL ?? ""),
  );
}
