import * as oidc from "openid-client";
import { hashToken } from "./credentials.ts";
import type { Account } from "./accounts.ts";
import type { KeyValueStore } from "../storage/types.ts";

export const googleTTL = 300;
export const googleCookie = "__Host-sat-google";
const issuer = "https://accounts.google.com";
const callback = "/api/auth/google/callback";

export function googleProvider(env: Record<string, string | undefined>) {
  const id = env.SAT_GOOGLE_CLIENT_ID?.trim();
  const secret = env.SAT_GOOGLE_CLIENT_SECRET?.trim();
  const origin = env.SAT_PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (!id || !secret || !origin || !URL.canParse(origin)) return null;
  const base = new URL(origin);
  if (base.protocol !== "https:" || base.origin !== origin) return null;
  // Pinned OIDC metadata. The browser never selects an issuer or a return URL.
  const config = new oidc.Configuration(
    {
      issuer,
      authorization_endpoint: issuer + "/o/oauth2/v2/auth",
      token_endpoint: "https://oauth2.googleapis.com/token",
      jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
    },
    id,
    {
      client_secret: secret,
      id_token_signed_response_alg: "RS256",
      [oidc.clockTolerance]: 5,
    },
  );
  config.timeout = 10;
  oidc.enableNonRepudiationChecks(config);
  return { config, id, origin, redirect: origin + callback };
}
export type Provider = NonNullable<ReturnType<typeof googleProvider>>;
export type LinkProof = {
  accountId: string;
  version: number;
  sessionHash: string;
};
export type GoogleAttempt = {
  state: string;
  nonce: string;
  verifier: string;
  proof: LinkProof | null;
  expires: number;
};
export const attemptKey = (handle: string) =>
  "auth-google:" + hashToken(handle);

export async function authorize(provider: Provider, proof: LinkProof | null) {
  const attempt: GoogleAttempt = {
    state: oidc.randomState(),
    nonce: oidc.randomNonce(),
    verifier: oidc.randomPKCECodeVerifier(),
    proof,
    expires: Date.now() + googleTTL * 1000,
  };
  const url = oidc.buildAuthorizationUrl(provider.config, {
    response_type: "code",
    scope: "openid email",
    prompt: "select_account",
    redirect_uri: provider.redirect,
    state: attempt.state,
    nonce: attempt.nonce,
    code_challenge: await oidc.calculatePKCECodeChallenge(attempt.verifier),
    code_challenge_method: "S256",
  });
  return { attempt, url: url.href };
}

// Claim before exchange, even for cancellation. Never retry a spent authorization code.
export async function claimAttempt(
  store: Pick<KeyValueStore, "get" | "compareAndSet">,
  handle: string,
  params: URLSearchParams,
) {
  if (!/^[\w-]{43}$/.test(handle)) return null;
  const key = attemptKey(handle);
  const attempt = await store.get<GoogleAttempt>(key);
  if (
    !attempt ||
    !attempt.state ||
    attempt.expires <= Date.now() ||
    params.getAll("state").length !== 1 ||
    params.get("state") !== attempt.state
  )
    return null;
  return (await store.compareAndSet(key, attempt, { spent: true }, googleTTL))
    ? attempt
    : null;
}

export async function googleIdentity(
  provider: Provider,
  attempt: GoogleAttempt,
  params: URLSearchParams,
) {
  const url = new URL(provider.redirect);
  url.search = params.toString();
  const tokens = await oidc.authorizationCodeGrant(provider.config, url, {
    expectedState: attempt.state,
    expectedNonce: attempt.nonce,
    pkceCodeVerifier: attempt.verifier,
  });
  const claims = tokens.claims();
  if (
    !claims ||
    claims.email_verified !== true ||
    typeof claims.email !== "string" ||
    claims.email.length > 180 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    claims.sub.length > 255 ||
    claims.iat > Date.now() / 1000 + 5 ||
    (claims.azp !== undefined && claims.azp !== provider.id)
  )
    throw Error("Google identity could not be verified.");
  // Store neither the provider tokens nor a raw subject identifier.
  return {
    email: claims.email.toLowerCase(),
    subject: hashToken(issuer + "|" + claims.sub),
  };
}

export function googleAccountMatches(
  account: Account | null,
  identity: Awaited<ReturnType<typeof googleIdentity>>,
  proof: LinkProof | null,
  session: LinkProof | null,
): account is Account {
  if (
    !account?.emailVerifiedAt ||
    account.deletedAt ||
    account.suspended ||
    account.emailVerificationRequired ||
    account.email !== identity.email
  )
    return false;
  if (!proof) return !session && account.googleSubject === identity.subject;
  return (
    !account.googleSubject &&
    proof.accountId === account.id &&
    proof.version === (account.sessionVersion ?? 0) &&
    proof.accountId === session?.accountId &&
    proof.version === session.version &&
    proof.sessionHash === session.sessionHash
  );
}
