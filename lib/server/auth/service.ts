import "server-only";
import { kvGet, kvSet, kvSetNX, rateLimited } from "../storage";
import {
  makePasswordHash,
  checkPassword,
  randomId,
  hashToken,
} from "./credentials";
import { publicAccount, ensureAccountRole, type Account } from "./accounts";
import { establishSession } from "./sessions";
import { getWorkspaceVersioned } from "../workspaces";
import { requestedRole } from "../../roles";
import { validInstructorCode } from "./invitations";
import { reject } from "../errors";

export async function activateInstructor(
  account: Account,
  input: Record<string, unknown>,
) {
  if (account.role === "instructor") return { user: publicAccount(account) };
  if (!validInstructorCode(input.instructorCode))
    return reject(
      "Invalid instructor invitation code. Use the instructor code in Settings, not a classroom join code. Check for typing errors.",
      403,
    );
  const upgraded: Account = { ...account, role: "instructor" };
  await kvSet(`user:${account.id}`, upgraded);
  return { user: publicAccount(upgraded) };
}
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
    if (!role) return reject("Choose a valid account type.");
    if (role === "instructor") {
      if (!process.env.INSTRUCTOR_INVITE_CODE)
        return reject(
          "Instructor registrations are not configured. Contact the site administrator.",
          503,
        );
      if (!validInstructorCode(input.instructorCode))
        return reject(
          "Invalid instructor invitation code. Use the instructor code in Settings, not a classroom join code. Check for typing errors.",
          403,
        );
    }
    const id = randomId();
    const account: Account = {
      id,
      name,
      email,
      createdAt: new Date().toISOString(),
      passwordHash: makePasswordHash(password),
      role,
    };
    if (!(await kvSetNX(`email:${hashToken(email)}`, id)))
      return reject(
        "This email already has an account. Sign in and use Settings → Activate instructor access rather than registering again.",
        409,
      );
    await kvSet(`user:${id}`, account);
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
  await establishSession(upgraded.id);
  return {
    user: publicAccount(upgraded),
    ...(await getWorkspaceVersioned(upgraded.id)),
    status: 200,
  };
}
