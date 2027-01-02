import "server-only";
import { claimInvitation } from "./invitations";
import { accountMail } from "./email-provider";
import { parseSetup } from "../../domain/account-setup";
import { validAccountName } from "../../domain/account-profile";
import { entitlements } from "../entitlements";
import { adminFactor, matchingStep } from "./admin-factor";
import { storage, kvGet, kvSetNX, rateLimited } from "../storage";
import {
  makePasswordHash,
  checkPassword,
  randomId,
  hashToken,
} from "./credentials";
import {
  accountForEmail,
  publicSessionAccount,
  ensureAccountRole,
  resolvedAccountRole,
  type Account,
} from "./accounts";
import { establishSession } from "./sessions";
import { getWorkspaceVersioned } from "../workspaces";
import { requestedRole, parseExamTrack } from "../../roles";
import { indexAccountForAdmin } from "../account-directory";
import { reject } from "../errors";
import { recordPlatformActivity } from "../platform-activity";
import {
  assertEmailVerificationConfigured,
  sendVerificationEmail,
} from "./email-verification";
import { submitStaffRequest } from "../staff-requests";
import { persistRegistration } from "./registration";
import { studentOnboardingWorkspace } from "../../domain/registration-onboarding";
import { effectiveWorkspaceExperience, isWorkspaceExperience } from "../../domain/workspace-experience";
import type { EmailRequestContext } from "./email-policy";

export async function authenticate(
  action: "login" | "register",
  input: Record<string, unknown>,
  ip: string,
  context?: EmailRequestContext,
) {
  const email = String(input.email ?? "")
    .trim()
    .toLowerCase();
  const password = typeof input.password === "string" ? input.password : "";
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
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!validAccountName(name))
      return reject("Name must contain 2–60 characters.");
    const role = requestedRole(input.role);
    if (role !== "student" && role !== "parent" && role !== "center")
      return reject(
        "Choose a valid registration role. Teaching access requires administrator approval.",
        403,
      );
    const preferredExam = parseExamTrack(input.preferredExam ?? "sat");
    if (!preferredExam)
      return reject("Only SAT registration is currently available.");
    const requestedAccessRole =
      input.requestedRole === "instructor" ? "instructor" : undefined;
    if (
      input.requestedRole !== undefined &&
      input.requestedRole !== "instructor"
    )
      return reject("Invalid requested access role.");
    if (requestedAccessRole && role !== "student")
      return reject(
        "Instructor access requests must start from a student account.",
        403,
      );
    const initialWorkspace =
      input.studentOnboarding === undefined
        ? undefined
        : studentOnboardingWorkspace(input.studentOnboarding, name);
    if (
      input.studentOnboarding !== undefined &&
      (role !== "student" || requestedAccessRole || !initialWorkspace)
    )
      return reject("Invalid student study preferences for this account type.");
    const setup =
      input.setup === undefined
        ? undefined
        : parseSetup(
            input.setup,
            requestedAccessRole ?? role,
            initialWorkspace?.target,
          );
    if (setup === null)
      return reject("Review your setup details and section goals.");
    const experience = input.workspaceExperience;
    if (
      experience !== undefined &&
      (role !== "student" ||
        requestedAccessRole ||
        !isWorkspaceExperience(experience))
    )
      return reject("Choose a valid workspace for a student account.");
    // Never create an account that cannot complete the required ownership check.
    const emailDelivery = assertEmailVerificationConfigured(context);
    const id = randomId();
    if (isWorkspaceExperience(experience)) {
      const access = await entitlements.snapshot({ id, role: "student" });
      if (effectiveWorkspaceExperience(experience, access.workspaces) !== experience)
        return reject("Choose an available student workspace.", 403);
    }
    const account: Account = {
      ...(setup ? { setup } : {}),
      id,
      name,
      email,
      createdAt: new Date().toISOString(),
      passwordHash: await makePasswordHash(password),
      role,
      preferredExam,
      ...(isWorkspaceExperience(experience)
        ? { workspaceExperience: experience }
        : {}),
      emailVerificationRequired: true,
      ...(role==="center"&&(process.env.VERCEL||process.env.SAT_STAGING==="1"||process.env.SAT_REQUIRE_CENTER_REVIEW==="1")?{
        centerReview:{status:"pending" as const,revision:randomId(),at:new Date().toISOString(),note:"",history:[]},
      }:{}),
      ...(requestedAccessRole ? { requestedAccessRole } : {}),
    };
    // Neither delivery outcomes nor existing email claims are public account lookups.
    const accepted = {
      verificationRequired: true,
      email,
      emailDelivery,
      status: 202,
    };
    // Public signup and optional, single-use links share the same role checks.
    // An explicitly supplied link must still match the email and requested role.
    const release = input.invitation === undefined
      ? undefined
      : await claimInvitation(storage, input.invitation, email, requestedAccessRole ?? role, id);
    if (release === null)
      return reject("This invitation is invalid or expired. Start a new registration without the link.", 403);
    try {
      const created = await persistRegistration(
        storage,
        `email:${hashToken(email)}`,
        account,
        initialWorkspace ?? undefined,
      );
      if (!created) return accepted;
    } catch (error) {
      if (release && await storage.get("email:" + hashToken(email)) === null) await release();
      throw error;
    }
    await accountMail(emailDelivery, async () => {
      // Keep the account pending until the registered email address is proven.
      // The admin index is best-effort and does not grant any workspace access.
      try {
        await indexAccountForAdmin(account);
      } catch {
        console.warn(
          "Administrative directory indexing unavailable during registration.",
        );
      }
      try {
        await sendVerificationEmail(account, ip, context);
      } catch {
        console.warn("Registration verification email was not delivered.");
      }
    });
    return accepted;
  }
  const account = await accountForEmail(email);
  // Pay the same password derivation cost for unknown addresses.
  const matches = await checkPassword(
    password,
    account?.passwordHash ?? "unknown:" + "0".repeat(128),
  );
  if (!account || !matches) {
    // IP limits alone are insufficient when attackers rotate addresses.
    // Count ONLY failed credentials per normalized email (hashed at rest).
    // A legitimate student with the correct password is not locked out
    // merely because somebody else repeatedly guessed that address.
    if (await rateLimited(`auth-account:${hashToken(email)}`, 35, 900))
      return reject(
        "Too many failed sign-in attempts for this account. Try again later.",
        429,
      );
    return reject("Email or password is incorrect.", 401);
  }
  if (account.emailVerificationRequired && !account.emailVerifiedAt)
    return reject(
      "Verify your email address before signing in. You can request a new verification link.",
      403,
    );
  return signInAccount(account, input.authenticator);
}

export async function signInAccount(account: Account, authenticator?: unknown) {
  if(account.suspended || account.deletedAt) return reject("Account suspended. Contact your administrator.",403);
  const authenticatedVersion = account.sessionVersion ?? 0;
  const upgraded = await ensureAccountRole(account);
  let staffRequestSubmitted = false;
  if (upgraded.requestedAccessRole === "instructor") {
    try {
      const request = await submitStaffRequest(upgraded.id, "instructor", {
        fromRegistration: true,
      });
      staffRequestSubmitted =
        request?.role === "instructor" && request.status === "pending";
    } catch {
      console.warn(
        "Deferred instructor access request could not be submitted.",
      );
    }
  }
  // Gradually include existing accounts without enumerating private storage.
  try {
    await indexAccountForAdmin(upgraded);
  } catch {
    console.warn("Administrative directory indexing unavailable during login.");
  }
  const workspace = await getWorkspaceVersioned(upgraded.id);
  const latest = await kvGet<Account>(`user:${upgraded.id}`);
  if (!latest || latest.deletedAt || latest.suspended || latest.email !== account.email || (latest.sessionVersion ?? 0) !== authenticatedVersion)
    return reject("Your password changed while signing in. Try again.", 401);
  const user = publicSessionAccount(latest, await resolvedAccountRole(latest));
  const factor = user.role === "admin" ? adminFactor(latest.id, latest.adminGrantNonce) : null;
  if (factor === false) return reject("An operator must provision your administrator authenticator before sign-in.", 403);
  if (factor) {
    if (!authenticator) return reject("Enter your administrator authenticator code.", 401);
    if (await rateLimited("admin-factor:" + latest.id, 8, 300)) return reject("Too many attempts. Try again in five minutes.", 429);
    const step = matchingStep(factor.key, authenticator);
    if (step === null || !(await kvSetNX("admin-factor-used:" + factor.binding + ":" + step, true, 120)))
      return reject("Enter a fresh administrator authenticator code.", 401);
  }
  await establishSession(upgraded.id, authenticatedVersion, factor?.binding);
  await recordPlatformActivity("sign-in").catch(() => {
    console.warn("Platform activity counter unavailable for sign-in.");
  });
  return {
    user,
    ...workspace,
    staffRequestSubmitted,
    status: 200,
  };
}
