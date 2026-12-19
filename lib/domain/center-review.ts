import type { AccountSetup } from "./account-setup.ts";
export type CenterDecision = "pending" | "approved" | "rejected" | "suspended";
export type CenterReview = {
  status: CenterDecision;
  revision: string;
  at: string;
  note: string;
  disputedReviewer?: string;
  history: { note?:string;evidence?:string;status: CenterDecision; at: string; actor: string }[];
};
export type CenterReviewView = {
  status: CenterDecision | "existing";
  revision: string;
  at: string;
  note: string;
  submitted?: boolean;
  disputed?: boolean;
  details: Pick<
    AccountSetup,
    "organization" | "coordinator" | "documentation" | "preference"
  >;
  history?: CenterReview["history"];
};
export function centerRestricted(account: { centerReview?: CenterReview }) {
  return Boolean(
    account.centerReview && account.centerReview.status !== "approved",
  );
}
