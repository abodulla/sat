import "server-only";
import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { cloudEnabled, kvGet, kvSet, kvDel } from "../storage";
import { ApplicationError } from "../errors";
import { hashToken } from "./credentials";
import { ensureAccountRole, resolvedAccountRole, type Account } from "./accounts";
export const SESSION_AGE = 60 * 60 * 24 * 7;
import { adminFactor } from "./admin-factor";
type SessionRecord = string | {userId:string;version:number;factor?:string};
export async function establishSession(userId: string, version = 0, factor?: string) {
  const value = randomBytes(32).toString("base64url");
  await kvSet(`session:${hashToken(value)}`, {userId,version,...(factor ? {factor} : {})}, SESSION_AGE);
  (await cookies()).set("sat_session_next", value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_AGE,
  });
}
export async function loggedInAccount(options?:{centerReview?:boolean}): Promise<Account | null> {
  if (!cloudEnabled) return null;
  const value = (await cookies()).get("sat_session_next")?.value;
  if (!value) return null;
  const session = await kvGet<SessionRecord>(`session:${hashToken(value)}`);
  if (!session) return null;
  // Legacy sessions stored only the account ID. They remain valid only
  // before the account has changed its recovery/session generation.
  const userId = typeof session === "string" ? session : session.userId;
  const issuedVersion = typeof session === "string" ? 0 : session.version;
  const account = await kvGet<Account>(`user:${userId}`);
  if (!account || account.deletedAt || account.suspended || (account.sessionVersion ?? 0) !== issuedVersion) return null;
  const persisted = await ensureAccountRole(account);
  if (persisted.deletedAt || persisted.suspended || (persisted.sessionVersion ?? 0) !== issuedVersion) return null;
  // Never trust a persisted "admin" role. The allowlist and admin-issued
  // grant are checked against server storage on every authenticated request.
  const role = await resolvedAccountRole(persisted);
  const expected = (await headers()).get("x-sat-owner");
  if (expected && expected !== userId + ":" + role) return null;
  if(role==="center"&&persisted.centerReview&&persisted.centerReview.status!=="approved"&&!options?.centerReview)return null;
  if (role === "admin") {
    const policy = adminFactor(userId, persisted.adminGrantNonce);
    if (policy === false || (policy && (typeof session === "string" || session.factor !== policy.binding))) return null;
  }
  return { ...persisted, role };
}
export async function dropSession(expectedAccountId: string | null = null) {
  const store = await cookies();
  const value = store.get("sat_session_next")?.value;
  if (value && cloudEnabled) {
    const key = `session:${hashToken(value)}`;
    if (expectedAccountId !== null) {
      const session = await kvGet<SessionRecord>(key);
      const userId = typeof session === "string" ? session : session?.userId;
      if (userId && userId !== expectedAccountId)
        throw new ApplicationError("The signed-in account changed. Reopen the workspace for the correct account.", 409);
    }
    await kvDel(key);
  }
  store.delete("sat_session_next");
}
