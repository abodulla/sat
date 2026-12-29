import type { Briefing, BriefingItem } from "./admin-briefing.ts";

export function urgentReview(item: BriefingItem, generatedAt: string) {
  return item.priority === "High" || (item.due !== null && item.due < Date.parse(generatedAt));
}

export function unassignedCase(item: BriefingItem) {
  return item.category === "Case" && item.status === "Open";
}

/** Only use the current administrator's scoped, open briefing rows. */
export function reviewQueues(briefing: Briefing | undefined) {
  if (!briefing) return null;
  const cases = briefing.items.filter(item => item.category === "Case");
  const incidents = cases.filter(item => item.caseKind === "incident" || item.caseKind === "relationship");
  return {
    urgent: briefing.items.filter(item => urgentReview(item, briefing.generatedAt)).length,
    approvals: briefing.items.filter(item => item.category === "Approval").length,
    tickets: cases.filter(item => item.caseKind === "support").length,
    unassigned: cases.filter(unassignedCase).length,
    incidents: incidents.length,
    reviewer: incidents[0]?.owner,
  };
}
