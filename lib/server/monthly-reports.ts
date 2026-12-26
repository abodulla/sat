import "server-only";
import type { NextRequest } from "next/server";
import { guardianPermissions } from "../domain/consent-links";
import { familyResults, reportText } from "../domain/family-results";
import { workspaceRevision as digest } from "../domain/workspace-revisions";
import { retryAtomicUpdate } from "../domain/atomic-update";
import type { Impact, Ledger } from "../domain/academic-review";
import { originalVersion } from "./academic-version";
import { personalChanges } from "./academic-records";
import { approvedRecord, visibleParentRooms } from "./consent-links";
import { loggedInAccount } from "./auth/sessions";
import {
  emailRequestContext,
  localEmailOrigin,
  isHostedEnvironment,
  localEmailRuntimeAllowed,
} from "./auth/email-policy";
import type { Account } from "./auth/accounts";
import { cloudProvider, kvGet, kvSetNX, kvCompareAndSet } from "./storage";
import { getWorkspace } from "./workspaces";
import { entitlements, entitlementActor } from "./entitlements";
import { commercialRequest, commercialBody } from "./entitlements/http";
import { EntitlementFailure, conflict, invalid } from "./entitlements/policy";

const denied = (): never => {
  throw new EntitlementFailure(
    "scope_forbidden",
    "Report unavailable. Refresh the connection and check sharing.",
    403,
  );
};
const changed = () =>
  conflict(
    "This report changed. Review the current version before continuing.",
  );
const reportsKey = (id: string) => "family-monthly:v1:" + id;
const reference = (room: string, assignment: string) =>
  digest([room, assignment]);
type ReportEvent = {
  month: string;
  guardian: string;
  version: string;
  at: number;
  status: "approved" | "rejected" | "delivered" | "suppressed";
  snapshot?: {
    grants: string;
    report: string;
    assignments: string[];
    personal: string[];
  };
};
const read = (learner: string) => kvGet<ReportEvent[]>(reportsKey(learner));

// Only aggregate impacts leave this service. A correction may touch more than
// one learner or several approved periods for the same learner.
export async function monthlyImpact(
  studentIds: string[],
  scope: string,
  assignmentId: string,
  impacts?: Impact[],
) {
  const versions: string[] = [];
  for (const learner of new Set(studentIds)) {
    const latest = new Map<string, ReportEvent>();
    for (const row of (await read(learner)) ?? [])
      latest.set(row.guardian + row.month, row);
    for (const event of latest.values()) {
      const saved = event.snapshot;
      if (event.status !== "approved" || !saved) continue;
      const affected =
        scope === "personal"
          ? saved.personal.some(
              (id) => !impacts || impacts.some((i) => i.attempt === id),
            )
          : saved.assignments.includes(reference(scope, assignmentId));
      if (!affected) continue;
      const grant = await approvedRecord("parent", learner, event.guardian);
      if (!grant) continue;
      const allowed = guardianPermissions(grant);
      if (
        saved.grants === digest([grant.updatedAt, allowed]) &&
        allowed.scores &&
        (scope === "personal" || allowed.assignments)
      )
        versions.push(event.version);
    }
  }
  return { count: versions.length, revision: digest(versions.sort()) };
}

function localOnly(req: NextRequest) {
  try {
    localEmailOrigin(emailRequestContext(req));
  } catch {
    return false;
  }
  return (
    localEmailRuntimeAllowed(process.env, cloudProvider) ||
    (!isHostedEnvironment(process.env) &&
      process.env.SAT_ACADEMIC_COPY === "isolated-http-fixture" &&
      /^http:\/\/127\.0\.0\.1:\d+$/.test(
        process.env.UPSTASH_REDIS_REST_URL ?? "",
      ))
  );
}

export function familyRequest(req: NextRequest, monthly: boolean) {
  return commercialRequest(req, { write: true }, async (actor) => {
    const params = req.nextUrl.searchParams;
    const learner = params.get("learner") ?? "";
    const guardian = monthly ? (params.get("guardian") ?? "") : actor.id;
    const consent = params.get("consent") ?? "";
    const month = params.get("month") ?? "";
    const student = actor.role === "student";
    if (
      ![learner, guardian].every((id) => /^[0-9a-f-]{36}$/i.test(id)) ||
      !(student
        ? monthly && actor.id === learner
        : actor.role === "parent" && actor.id === guardian)
    )
      return denied();
    if (
      (monthly || month) &&
      (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) ||
        month > new Date().toISOString().slice(0, 7))
    )
      return invalid("Select a current or previous reporting month.");
    const input = req.method === "POST" ? await commercialBody(req) : null;
    const download = input?.action === "download";
    if (
      input &&
      (!monthly ||
        (!student && !download) ||
        !["approve", "reject", "deliver", "download"].includes(
          String(input.action),
        ) ||
        typeof input.version !== "string")
    )
      return denied();
    const local = localOnly(req);
    const same = (e: ReportEvent) =>
      e.month === month && e.guardian === guardian;
    const store = (
      edit: (events: ReportEvent[]) => Promise<ReportEvent | undefined>,
    ) =>
      retryAtomicUpdate<ReportEvent[], ReportEvent[]>(
        () => read(learner),
        async (old) => {
          const events = old ?? [];
          const event = await edit(events);
          if (!event) return { result: events };
          events.push(event);
          return { next: events, result: events };
        },
        (old, next) =>
          old
            ? kvCompareAndSet(reportsKey(learner), old, next)
            : kvSetNX(reportsKey(learner), next),
      );
    const grant = async () => {
      const current = await loggedInAccount();
      if (current?.id !== actor.id || current.role !== actor.role)
        return denied();
      const record = await approvedRecord("parent", learner, guardian);
      if (!record || record.updatedAt !== consent) return denied();
      const allowed = guardianPermissions(record);
      if (!allowed.scores && !allowed.activity && !allowed.assignments)
        return denied();
      return allowed;
    };
    async function generate() {
      const allowed = await grant();
      await entitlements.require(actor, "reports.detailed");
      const [child, parent] = await Promise.all(
        [learner, guardian].map((id) => kvGet<Account>("user:" + id)),
      );
      if (
        !child ||
        !parent ||
        [child, parent].some(
          (a) => a.suspended || a.deletedAt || a.emailVerificationRequired,
        )
      )
        return denied();
      const [data, rooms, access] = await Promise.all([
        allowed.scores || allowed.activity ? getWorkspace(learner) : undefined,
        allowed.assignments
          ? visibleParentRooms({ ...child, role: "student" })
          : [],
        allowed.scores && allowed.assignments && allowed.activity
          ? entitlements.snapshot(
              entitlementActor({ ...child, role: "student" }),
            )
          : undefined,
      ]);
      const shared = new Set<string>();
      const results = familyResults(
        data,
        rooms,
        learner,
        allowed,
        {
          standard: !!access?.features["mastery.recovery"].allowed,
          advanced: !!access?.features["analytics.advanced"].allowed,
        },
        originalVersion,
        month,
        Date.now(),
        (room, assignment) => shared.add(reference(room, assignment)),
      );
      const recipient = parent.name + " (" + parent.email + ")";
      const report = monthly
        ? reportText(results, month, child.name, recipient)
        : "";
      const personal =
        monthly && allowed.scores && data
          ? [
              ...data.practices
                .filter((p) => p.date.slice(0, 7) === month)
                .map((p) => p.id),
              ...(data.mockExams ?? [])
                .filter((e) => e.completedAt.slice(0, 7) === month)
                .map((e) => e.id),
            ]
          : [];
      const revisions = personal.length
        ? (await personalChanges(learner))
            .filter((c) => c.impacts.some((i) => personal.includes(i.attempt)))
            .map((c) => c.id)
        : [];
      const assignments = [...shared].sort();
      if (monthly && allowed.scores)
        for (const room of rooms) {
          const submissions = room.submissions.filter(
            (s) =>
              s.studentId === learner &&
              shared.has(reference(room.id, s.assignmentId)),
          );

          const ledger = (room as { academic?: Ledger }).academic;
          for (const c of ledger?.corrections ?? [])
            if (
              c.impacts.some((i) => submissions.some((s) => s.id === i.attempt))
            )
              revisions.push(c.id);
        }
      if (digest(await grant()) !== digest(allowed)) return denied();
      const version = digest([
        learner,
        guardian,
        month,
        consent,
        allowed,
        report,
        assignments,
        personal.sort(),
        revisions.sort(),
      ]);
      return {
        version,
        report,
        results,
        assignments,
        personal,
        grants: digest([consent, allowed]),
      };
    }
    if (!monthly) return { report: (await generate()).results };
    // The durable delivery receipt IS the local inbox entry. No separate send,
    // acknowledgement or external queue can race this conditional write.
    let events: ReportEvent[];
    if (input && !download) {
      try {
        events = await store(async (rows) => {
          const state = await generate();
          const { version, report, assignments, personal } = state;
          if (input.version !== version) return changed();
          const last = rows.filter(same).at(-1);
          const existing = last?.version === version ? last : undefined;
          const base = { month, guardian, version, at: Date.now() };
          if (input.action === "deliver") {
            if (!local) return denied();
            if (existing?.status === "delivered") return;
            if (
              existing?.status !== "approved" ||
              existing.snapshot?.report !== report
            )
              return changed();
            await entitlements.require(
              { id: guardian, role: "parent" },
              "reports.detailed",
            );
            const current = await generate();
            if (current.version !== version) return changed();
            return { ...base, status: "delivered" };
          }
          if (
            existing?.status === "delivered" ||
            rows.some(
              (e) =>
                same(e) && e.version === version && e.status === "delivered",
            )
          )
            return changed();
          if (input.action === "approve") {
            if (existing?.status === "approved") return;
            return {
              ...base,
              status: "approved",
              snapshot: { report, assignments, personal, grants: state.grants },
            };
          }
          if (existing?.status === "rejected") return;
          return { ...base, status: "rejected" };
        });
      } catch (error) {
        if (
          input.action === "deliver" &&
          error instanceof EntitlementFailure &&
          [403, 409].includes(error.status)
        ) {
          await store(async (rows) => {
            const last = rows.filter(same).at(-1);
            if (last?.status === "approved" && last.version === input.version)
              return {
                guardian,
                month,
                version: last.version,
                at: Date.now(),
                status: "suppressed",
              };
          });
        }
        throw error;
      }
    } else events = (await read(learner)) ?? [];
    const { version, report } = await generate();
    const entries = events.filter(same);
    const last = entries.at(-1);
    const status = !last
      ? "draft"
      : last.version !== version
        ? "stale"
        : last.status;
    if (!student && (!local || status !== "delivered")) {
      if (download) return denied();
      return { status: "unavailable" };
    }
    if (download) {
      if (version !== input.version || status !== "delivered") return denied();
      await entitlements.require(actor, "reports.detailed", { consume: true });
      if ((await generate()).version !== version) return denied();
    }
    if (!student) return { version, status, report };
    return {
      version,
      status,
      report,
      local,
      history: entries.map(({ at, status }) => ({ at, status })),
    };
  });
}
