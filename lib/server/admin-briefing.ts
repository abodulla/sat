import "server-only";
import { providerReport } from "./provider-cost";
import type { NextRequest } from "next/server";
import type { Cases } from "../domain/cases";
import type { Ledger } from "../domain/academic-review";
import { isPrimaryAdminId } from "../domain/admin-access";
import {
  caseActions,
  dailyBriefing,
  type BriefingItem,
} from "../domain/admin-briefing";
import { workspaceRevision } from "../domain/workspace-revisions";
import { ledgerKey } from "./academic-records";
import { listPendingStaffRequests, readStaffRequest } from "./staff-requests";
import { currentRegister, prioritizeCases } from "./administrative-duties";
import { type Account, resolvedAccountRole } from "./auth/accounts";
import { kvGet, checkStorage, cloudEnabled } from "./storage";
import { emailRequestContext } from "./auth/email-policy";
import { emailDeliveryForRequest } from "./auth/email-provider";
import { configuredMailbox } from "./auth/configured-mailbox";
import { studyAgentProvider } from "./study-agent";
import { tutorChatProvider } from "../domain/ai-provider";
import { academicReview } from "./academic-review";

async function staff(primary: boolean, actor: string) {
  const rows: BriefingItem[] = [];
  let offset: number | null = 0;
  while (offset !== null) {
    const batch = await listPendingStaffRequests(primary, offset);
    for (const request of batch.requests) {
      if (
        request.id === actor ||
        (request.disputed &&
          (await readStaffRequest(request.id))?.disputedReviewer === actor)
      )
        continue;
      rows.push({
        id: "staff:" + (request.requestId ?? request.id),
        offset,
        category: "Approval",
        title:
          request.requestedRole === "admin"
            ? "Administrator access"
            : "Instructor access",
        owner: "Unassigned",
        due: null,
        status: request.disputed ? "Independent review" : "Pending",
        priority: "Normal",
        action: "Review application",
        page: "admin-approvals",
      });
    }
    offset = batch.nextOffset;
  }
  return rows;
}

async function services(req: NextRequest) {
  const rows: BriefingItem[] = [];
  const alert = (key: string, title: string, status = "Not configured") =>
    rows.push({
      id: "service:" + key,
      category: "Service",
      title,
      status,
      owner: "Unassigned",
      due: null,
      priority: key === "storage" || key === "mail" ? "High" : "Normal",
      action: "Check integration",
      page: "admin-integrations",
    });
  if (!cloudEnabled || !(await checkStorage().catch(() => false)))
    alert("storage", "Account storage", "Unavailable");
  if (emailDeliveryForRequest(emailRequestContext(req)) === "unavailable")
    alert("mail", "Transactional email");
  if (!configuredMailbox(process.env.SAT_SUPPORT_EMAIL))
    alert("support", "Support contact");
  if (!studyAgentProvider()) alert("agent", "AI Study Agent");
  const costs = await providerReport().catch(() => null);
  if (
    !costs ||
    Object.values(costs.services).some((row) => row.responses > row.priced)
  ) {
    rows.push({
      id: "service:costs",
      category: "Service",
      title: "AI cost coverage",
      status: costs ? "Unpriced responses" : "Report unavailable",
      owner: "Unassigned",
      due: null,
      priority: "Normal",
      action: "Inspect usage",
      page: "admin-analytics",
    });
  }
  if (!tutorChatProvider(process.env)) alert("tutor", "AI Tutor");
  return rows;
}

async function cases(actor: string) {
  const rows = await prioritizeCases(
    (await kvGet<Cases>("beta-cases:v1")) ?? [],
  );
  const owners = new Map<string, string>();
  for (const row of rows) {
    if (
      row.status === "closed" ||
      !row.assigned ||
      owners.has(row.assigned) ||
      row.assigned === actor
    )
      continue;
    const owner = await kvGet<Account>("user:" + row.assigned);
    if (
      owner &&
      !owner.deletedAt &&
      !owner.suspended &&
      (await resolvedAccountRole(owner)) === "admin"
    )
      owners.set(row.assigned, owner.name);
    else owners.set(row.assigned, "Former administrator");
  }
  return caseActions(rows, actor, owners);
}

// Only primary administrators can review personal evidence and grants. Do not
// forward case text, learner names, reasons, learner evidence or academic data.
async function decisions(actor: Account) {
  const rows: BriefingItem[] = [];
  const { grants } = await currentRegister();
  for (const grant of grants) {
    if (
      grant.expiresAt <= Date.now() ||
      (grant.previewUntil ?? Infinity) <= Date.now()
    )
      continue;
    const staff = await kvGet<Account>("user:" + grant.staffId);
    if (
      !staff ||
      staff.suspended ||
      staff.deletedAt ||
      (await resolvedAccountRole(staff)) !== "instructor"
    )
      continue;
    rows.push({
      id: "duty:" + grant.id,
      category: "Responsibility",
      title: "Case desk · " + grant.scopes.join(" and "),
      status: grant.previewUntil
        ? "Awaiting confirmation"
        : (grant.startsAt ?? 0) > Date.now()
          ? "Scheduled"
          : "Assigned",
      priority: "Normal",
      owner: grant.recipient,
      due: grant.previewUntil ?? grant.reviewAt ?? grant.expiresAt,
      action: grant.previewUntil ? "Review proposal" : "Review duties",
      page: "admin-roles",
    });
  }
  for (const id of (await kvGet<string[]>("academic-inbox:v1")) ?? []) {
    const ledger = await kvGet<Ledger>(ledgerKey(id));
    const pending =
      ledger?.cases.filter(
        (c) =>
          ["submitted", "assigned", "accepted"].includes(
            c.history.at(-1)?.state ?? "",
          ) &&
          (!c.reviewer || c.reviewer === actor.id),
      ) ?? [];
    if (!pending.length) continue;
    // The review service also checks current evidence, active exams and account status.
    const scope = workspaceRevision(["inbox", id]);
    const board = await academicReview(actor, { scope });
    if (!("cases" in board) || board.unavailable) continue;
    for (const item of board.cases) {
      if (!pending.some((row) => row.id === item.id)) continue;
      const state = item.history.at(-1)!.state;
      rows.push({
        id: "review:" + item.id,
        category: "Academic",
        title: "Answer dispute · " + item.id.slice(0, 8),
        owner: item.mine ? "You" : "Unassigned",
        due: null,
        status: state,
        priority: "Normal",
        action:
          state === "submitted"
            ? "Assign review"
            : state === "accepted"
              ? "Review correction"
              : "Decide dispute",
        page: "admin-security",
        scope,
      });
    }
  }
  return rows;
}

export async function adminBriefing(actor: Account, req: NextRequest) {
  const primary = isPrimaryAdminId(
    actor.id,
    process.env.SAT_ADMIN_ACCOUNT_IDS,
    process.env.SAT_PRIMARY_ADMIN_ACCOUNT_ID,
  );
  const lists = await Promise.all([
    staff(primary, actor.id),
    cases(actor.id),
    services(req),
    primary ? decisions(actor) : [],
  ]);
  return dailyBriefing(lists.flat(), Date.now());
}
