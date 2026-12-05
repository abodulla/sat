import type {
  ConsentKind,
  parentProgressSummary,
} from "@/lib/domain/consent-links";
import type {
  CenterRoomSummary,
  ParentAssignmentSummary,
} from "@/lib/domain/consent-summaries";
export type ConsentLink = {
  id: string;
  email: string;
  name?: string;
  status: string;
  requestedAt: string;
  updatedAt?: string;
  resendAvailableAt?: string | null;
  shareAssignments?: boolean;
  assignments?: ParentAssignmentSummary[];
  progress?: ReturnType<typeof parentProgressSummary>;
  classrooms?: CenterRoomSummary[];
};
export type ConsentResponse = {
  kind: ConsentKind;
  view: "incoming" | "outgoing";
  links: ConsentLink[];
};
