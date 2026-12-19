import "server-only";
import { kvGet, kvSetNX, kvCompareAndSet, rateLimited } from "./storage";
import { loggedInAccount } from "./auth/sessions";
import { hashToken } from "./auth/credentials";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import { isPrimaryAdminId } from "../domain/admin-access";
import { retryAtomicUpdate } from "../domain/atomic-update";
import {
  authority,
  decision,
  reviewCoverage,
  scopesFor,
  sweep,
  type Register,
  type Grant,
  type Scope,
  type CoverageView,
} from "../domain/administrative-duties";
import { windowFor } from "../domain/permissions";
import type { Cases } from "../domain/cases";
import { reject } from "./errors";

const key = "administrative-coverage:v1";
const read = () => kvGet<Register>(key);
const empty = (): Register => ({ grants: [], priorities: {}, events: [] });
const commit = (old: Register | null, next: Register) =>
  old ? kvCompareAndSet(key, old, next) : kvSetNX(key, next);
function deny(): never {
  return reject("This administrative responsibility is unavailable.", 403);
}
async function verify(actor: Account) {
  const current = await loggedInAccount();
  if (!current || current.id !== actor.id || current.role !== actor.role)
    deny();
}
async function recipient(id: string, expiry: number) {
  const target = await kvGet<Account>("user:" + id);
  if (
    !target ||
    target.deletedAt ||
    target.suspended ||
    target.emailVerificationRequired ||
    expiry > (target.staffExpiresAt ?? Infinity) ||
    (await resolvedAccountRole(target)) !== "instructor"
  )
    reject("Choose an active instructor and stay within their access period.");
  return target;
}
function reason(input: unknown) {
  if (
    typeof input !== "string" ||
    input.trim().length < 5 ||
    input.length > 240
  )
    reject("Provide a reason of 5–240 characters.");
  return input.trim();
}
export async function currentRegister() {
  return retryAtomicUpdate<Register, Register>(
    read,
    (old) => {
      const book = old ?? empty();
      return sweep(book, Date.now())
        ? { next: book, result: book }
        : { result: book };
    },
    commit,
  );
}
export async function prioritizeCases(rows: Cases) {
  const book = await read();
  return rows
    .map((c) => ({
      ...c,
      priority: book?.priorities[c.id]?.priority ?? "Normal",
    }))
    .sort(
      (a, b) => Number(b.priority === "High") - Number(a.priority === "High"),
    );
}
function report(cases: Cases) {
  const counts = new Map<string, number>();
  for (const item of cases) {
    const row = [item.kind, item.status].join(",");
    counts.set(row, (counts.get(row) ?? 0) + 1);
  }
  return [
    "Category,Status,Count",
    ...Array.from(counts, ([label, n]) => label + "," + n),
  ].join("\r\n");
}
export async function coverage(
  actor: Account,
  input?: Record<string, unknown>,
): Promise<CoverageView & { csv?: string }> {
  if (actor.role !== "admin" && actor.role !== "instructor") deny();
  const manager =
    actor.role === "admin" &&
    isPrimaryAdminId(
      actor.id,
      process.env.SAT_ADMIN_ACCOUNT_IDS,
      process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
    );
  let csv: string | undefined;
  if (input) {
    if (await rateLimited("coverage:" + actor.id, 80, 300))
      reject("Try again shortly.", 429);
    const { action, grantId } = input;
    const scope: Scope | undefined =
      action === "export"
        ? "reports"
        : action === "prioritize"
          ? "triage"
          : undefined;
    if (!scope && !manager) deny();
    // Keep the work and its authority in one CAS. Any intervening reduction,
    // cancellation or revocation forces a fresh authorization on retry.
    csv = await retryAtomicUpdate<Register, string | undefined>(
      read,
      async (old) => {
        const book = old ?? empty();
        const now = Date.now();
        sweep(book, now);
        let result: string | undefined;
        if (scope) {
          if (
            typeof grantId !== "string" ||
            !authority(book, actor, scope, now, grantId)
          )
            deny();
          const cases = (await kvGet<Cases>("beta-cases:v1")) ?? [];
          if (scope === "reports") {
            result = report(cases);
            decision(
              book,
              actor.id,
              grantId,
              "Case report",
              "Approved",
              "Aggregate report requested",
            );
          } else {
            const item = cases.find(
              (c) =>
                c.id === input.id &&
                c.owner !== actor.id &&
                c.status === "open",
            );
            if (!item) deny();
            if (
              (book.priorities[item.id]?.version ?? "initial") !== input.version
            )
              reject("Case priority changed. Reload.", 409);
            const priority = input.priority;
            if (priority !== "Normal" && priority !== "High")
              reject("Choose a priority.");
            book.priorities[item.id] = {
              version: crypto.randomUUID(),
              priority,
            };
            decision(
              book,
              actor.id,
              grantId,
              "Case " + item.id.slice(0, 12) + " · " + priority,
              "Modified",
              reason(input.reason),
            );
          }
        } else if (action === "preview") {
          if (
            typeof input.email !== "string" ||
            input.email.length > 180 ||
            !input.email.includes("@")
          )
            reject("Enter an instructor email.");
          if (typeof input.expiresAt !== "number")
            reject("Set an expiration time.");
          const dates = windowFor(input, now);
          const id = await kvGet<string>(
            "email:" + hashToken(input.email.trim().toLowerCase()),
          );
          if (!id || id === actor.id)
            reject("Choose another active instructor.");
          const staff = await recipient(id, input.expiresAt);
          if (book.grants.length >= 500)
            reject("Close obsolete assignments first.", 409);
          const g: Grant = {
            ...dates,
            expiresAt: input.expiresAt,
            id: crypto.randomUUID(),
            staffId: id,
            recipient: staff.name + " · " + id.slice(0, 12),
            scopes: scopesFor(input.scopes),
            reason: reason(input.reason),
            previewUntil: now + 600000,
          };
          book.grants.push(g);
          decision(
            book,
            actor.id,
            g.id,
            "Preview for " +
              g.recipient.split(" · ").at(-1) +
              " · " +
              g.scopes.join(", "),
            "Pending",
            g.reason,
          );
        } else {
          const g = book.grants.find((g) => g.id === grantId);
          if (!g) deny();
          if (action === "review")
            reviewCoverage(book, g, actor.id, input, now);
          else if (g.previewUntil && action === "withdraw") {
            book.grants = book.grants.filter((item) => item !== g);
            decision(
              book,
              actor.id,
              g.id,
              "Coverage preview",
              "Withdrawn",
              "Preview cancelled by administrator",
            );
          } else if (
            g.previewUntil &&
            action === "confirm" &&
            input.confirmed === true &&
            Object.keys(input).length === 3
          ) {
            await recipient(g.staffId, g.expiresAt);
            if (g.reviewAt !== undefined && g.reviewAt <= Date.now())
              reject("Create a new preview with a future review.");
            delete g.previewUntil;
            decision(
              book,
              actor.id,
              g.id,
              "Duties for " +
                g.staffId.slice(0, 12) +
                " · " +
                g.scopes.join(", "),
              "Approved",
              g.reason,
            );
          } else deny();
        }
        return { next: book, result };
      },
      async (old, next) => {
        await verify(actor);
        const now = Date.now();
        if (scope && !authority(next, actor, scope, now, grantId)) deny();
        const before = old?.grants.find((g) => g.id === grantId);
        if (
          before &&
          (before.expiresAt <= now || (before.previewUntil ?? Infinity) <= now)
        )
          deny();
        if (next.grants.some((g) => g.id === grantId && g.expiresAt <= now))
          deny();
        return commit(old, next);
      },
    );
  }
  const initial = await currentRegister();
  const cases = authority(initial, actor, "triage", Date.now())
    ? await kvGet<Cases>("beta-cases:v1")
    : null;
  await verify(actor);
  // Final read after asynchronous work, including report generation.
  const book = (await read()) ?? empty();
  const now = Date.now();
  const triage = authority(book, actor, "triage", now);
  const reports = authority(book, actor, "reports", now);
  if (
    csv !== undefined &&
    !authority(book, actor, "reports", now, input?.grantId)
  )
    deny();
  const grants = book.grants
    .filter(
      (g) =>
        g.expiresAt > now &&
        (manager || (!g.previewUntil && g.staffId === actor.id)),
    )
    .map(({ staffId, reason, ...g }) => ({
      ...g,
      reason: manager ? reason : "",
    }));
  return {
    serverTime: now,
    manager,
    grants,
    work: { triage, reports },
    csv,
    queue: triage
      ? (cases ?? [])
          .filter((c) => c.status === "open" && c.owner !== actor.id)
          .map(({ id, kind, createdAt }) => ({
            id,
            kind,
            createdAt,
            ...(book.priorities[id] ?? {
              priority: "Normal" as const,
              version: "initial",
            }),
          }))
      : undefined,
  };
}
