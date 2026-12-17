import { randomBytes, createHash } from "node:crypto";
import type { KeyValueStore } from "../storage/types.ts";

type Invitation = {
  email: string;
  role: string;
  expiresAt: number;
  issuedBy: string;
  claimedBy?: string;
};
const keyFor = (token: string) =>
  "registration-invite:" + createHash("sha256").update(token).digest("hex");

export async function issueInvitation(
  store: KeyValueStore,
  email: string,
  role: string,
  issuedBy: string,
) {
  const token = randomBytes(32).toString("hex");
  const ttl = 48 * 3600;
  const expiresAt = Date.now() + ttl * 1000;
  if (
    !(await store.setIfAbsent(
      keyFor(token),
      { email, role, issuedBy, expiresAt },
      ttl,
    ))
  )
    throw new Error("Could not reserve invitation.");
  return { token, expiresAt };
}

export async function claimInvitation(
  store: KeyValueStore,
  token: unknown,
  email: string,
  role: string,
  accountId: string,
) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return null;
  const key = keyFor(token);
  const invite = await store.get<Invitation>(key);
  if (
    !invite ||
    invite.claimedBy ||
    invite.email !== email ||
    invite.role !== role ||
    !Number.isFinite(invite.expiresAt) ||
    invite.expiresAt <= Date.now()
  )
    return null;
  const claimed = { ...invite, claimedBy: accountId };
  const ttl = Math.max(1, Math.ceil((invite.expiresAt - Date.now()) / 1000));
  if (!(await store.compareAndSet(key, invite, claimed, ttl))) return null;
  // Only this reservation can be released after a failed account write.
  return () => store.compareAndSet(key, claimed, invite, ttl);
}
