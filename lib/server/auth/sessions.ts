import "server-only";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cloudEnabled, kvGet, kvSet, kvDel } from "../storage";
import { hashToken } from "./credentials";
import { ensureAccountRole, type Account } from "./accounts";
export const SESSION_AGE = 60 * 60 * 24 * 7;
export async function establishSession(userId: string) {
  const value = randomBytes(32).toString("base64url");
  await kvSet(`session:${hashToken(value)}`, userId, SESSION_AGE);
  (await cookies()).set("sat_session_next", value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_AGE,
  });
}
export async function loggedInAccount(): Promise<Account | null> {
  if (!cloudEnabled) return null;
  const value = (await cookies()).get("sat_session_next")?.value;
  if (!value) return null;
  const userId = await kvGet<string>(`session:${hashToken(value)}`);
  if (!userId) return null;
  const account = await kvGet<Account>(`user:${userId}`);
  return account ? ensureAccountRole(account) : null;
}
export async function dropSession() {
  const store = await cookies();
  const value = store.get("sat_session_next")?.value;
  if (value && cloudEnabled) await kvDel(`session:${hashToken(value)}`);
  store.delete("sat_session_next");
}
