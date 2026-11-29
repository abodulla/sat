import "server-only";
import { kvGet, kvSet, kvSetNX, rateLimited } from "../storage";
import {
  makePasswordHash,
  checkPassword,
  randomId,
  hashToken,
} from "./credentials";
import { publicAccount, ensureAccountRole, resolvedAccountRole, type Account } from "./accounts";
import { establishSession } from "./sessions";
import { getWorkspaceVersioned } from "../workspaces";
import { requestedRole, parseExamTrack } from "../../roles";
import { indexAccountForAdmin } from "../account-directory";
import { reject } from "../errors";
import { recordPlatformActivity } from "../platform-activity";

export async function authenticate(
  action: "login" | "register",
  input: Record<string, unknown>,
  ip: string,
) {
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  const password = String(input.password ?? "");
  if (
    await rateLimited(
      `ip:${hashToken(ip)}:${action}`,
      action === "register" ? 8 : 20,
      900,
    )
  )
    return reject("Too many attempts. Please try later.", 429);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180)
    return reject("Enter a valid email address.");
  if (password.length < 8 || password.length > 128)
    return reject("Password must contain 8–128 characters.");
  if (action === "register") {
    const name = String(input.name ?? "").trim();
    if (name.length < 2 || name.length > 60)
      return reject("Name must contain 2–60 characters.");
    const role = requestedRole(input.role);
    if (role !== "student" && role !== "parent" && role !== "center")
      return reject("Public registration is available for students, parents and learning centers. Instructors require administrator approval.", 403);
    const preferredExam = parseExamTrack(input.preferredExam ?? "sat");
    if (!preferredExam) return reject("Only SAT registration is currently available.");
    const id = randomId();
    const account: Account = {
      id,
      name,
      email,
      createdAt: new Date().toISOString(),
      passwordHash: makePasswordHash(password),
      role,
      preferredExam,
    };
    if (!(await kvSetNX(`email:${hashToken(email)}`, id)))
      return reject(
        "This email already has an account. Please sign in.",
        409,
      );
    await kvSet(`user:${id}`, account);
    // Registration remains usable if the independent administrative index is unavailable.
    try { await indexAccountForAdmin(account); }
    catch { console.warn("Administrative directory indexing unavailable during registration."); }
    await establishSession(id);
    return {
      user: publicAccount(account),
      ...(await getWorkspaceVersioned(id)),
      status: 201,
    };
  }
  const id = await kvGet<string>(`email:${hashToken(email)}`);
  const account = id ? await kvGet<Account>(`user:${id}`) : null;
  if (!account || !checkPassword(password, account.passwordHash)) {
    // IP limits alone are insufficient when attackers rotate addresses.
    // Count ONLY failed credentials per normalized email (hashed at rest).
    // A legitimate student with the correct password is not locked out
    // merely because somebody else repeatedly guessed that address.
    if (await rateLimited(`auth-account:${hashToken(email)}`, 35, 900))
      return reject("Too many failed sign-in attempts for this account. Try again later.", 429);
    return reject("Email or password is incorrect.", 401);
  }
  const upgraded = await ensureAccountRole(account);
  // Gradually include existing accounts without enumerating private storage.
  try { await indexAccountForAdmin(upgraded); }
  catch { console.warn("Administrative directory indexing unavailable during login."); }
  await establishSession(upgraded.id, upgraded.sessionVersion ?? 0);
  await recordPlatformActivity("sign-in").catch(() => {
    console.warn("Platform activity counter unavailable for sign-in.");
  });
  return {
    user: publicAccount(upgraded, await resolvedAccountRole(upgraded)),
    ...(await getWorkspaceVersioned(upgraded.id)),
    status: 200,
  };
}
