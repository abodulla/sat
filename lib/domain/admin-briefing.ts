import type { Cases } from "./cases.ts";

export type BriefingItem = {
  caseKind?: Cases[number]["kind"];
  id: string;
  category: "Approval" | "Service" | "Case" | "Academic" | "Responsibility";
  title: string;
  status: string;
  owner: string;
  due: number | null;
  priority: "High" | "Normal";
  action: string;
  page:
    | "admin-security"
    | "admin-approvals"
    | "admin-integrations"
    | "admin-analytics"
    | "admin-roles";
  scope?: string;
  offset?: number;
};
export type Briefing = { generatedAt: string; items: BriefingItem[] };

export function caseActions(
  rows: Cases,
  admin: string,
  owners: Map<string, string>,
): BriefingItem[] {
  const result: BriefingItem[] = [];
  for (const row of rows) {
    if (row.status === "closed" || row.owner === admin) continue;
    const mine = row.assigned === admin;
    const action =
      row.status === "open"
        ? "Claim case"
        : row.status === "review"
          ? mine
            ? "View pending review"
            : "Review decision"
          : mine
            ? "Respond to case"
            : "View assignment";
    result.push({
      id: "case:" + row.id,
      category: "Case",
      caseKind: row.kind,
      title:
        row.kind[0].toUpperCase() +
        row.kind.slice(1) +
        " · " +
        row.id.slice(0, 8),
      status:
        row.status === "review"
          ? "Independent review"
          : row.status === "assigned"
            ? "Assigned"
            : "Open",
      owner: !row.assigned
        ? "Unassigned"
        : mine
          ? "You"
          : (owners.get(row.assigned) ?? "Assigned administrator"),
      due: null,
      priority: row.priority ?? "Normal",
      action,
      page: "admin-security",
    });
  }
  return result;
}

export function dailyBriefing(rows: BriefingItem[], now: number): Briefing {
  const rank = (row: BriefingItem) =>
    row.due !== null && row.due < now ? 0 : row.priority === "High" ? 1 : 2;
  const items = Array.from(new Map(rows.map((r) => [r.id, r])).values());
  items.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.due ?? Infinity) - (b.due ?? Infinity) ||
      a.title.localeCompare(b.title),
  );
  return { generatedAt: new Date(now).toISOString(), items };
}
