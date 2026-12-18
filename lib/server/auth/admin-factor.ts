import { createHmac, timingSafeEqual } from "node:crypto";
import { hashToken } from "./credentials.ts";

type Policy = Record<string, string | undefined>;
// Provision independently, never from registration, role requests or backups.
// A missing or invalid hosted key must not silently disable the second factor.
export function adminFactor(
  id: string,
  nonce?: string,
  env: Policy = process.env,
) {
  const raw = env.SAT_ADMIN_TOTP_KEYS;
  if (raw === undefined && !env.VERCEL && env.SAT_STAGING !== "1") return null;
  try {
    const value = JSON.parse(raw || "{}")[id];
    if (typeof value === "string" && /^[A-Z2-7]{32}$/.test(value)) {
      const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
      const bits = Array.from(value, (c) =>
        alphabet.indexOf(c).toString(2).padStart(5, "0"),
      ).join("");
      const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
      return { key, binding: hashToken(JSON.stringify([id, nonce, value])) };
    }
  } catch {
    /* Invalid deployment secret. */
  }
  return false;
}

// RFC 6238, six digits, 30-second step. Return the counter for atomic redemption.
export function matchingStep(key: Buffer, input: unknown, now = Date.now()) {
  if (typeof input !== "string" || !/^\d{6}$/.test(input)) return null;
  const counter = Math.floor(now / 30000);
  let match: number | null = null;
  for (const step of [counter - 1, counter, counter + 1]) {
    if (step < 0) continue;
    const bytes = Buffer.alloc(8);
    bytes.writeBigUInt64BE(BigInt(step));
    const digest = createHmac("sha1", key).update(bytes).digest();
    const n = digest.readUInt32BE(digest[19] & 15) & 0x7fffffff;
    const code = String(n % 1000000).padStart(6, "0");
    if (timingSafeEqual(Buffer.from(code), Buffer.from(input))) match = step;
  }
  return match;
}
