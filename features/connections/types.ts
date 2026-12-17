import type {
  ConsentKind,
  sharedProgress, GuardianPermissions,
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
  permissions?: GuardianPermissions;
  attendance?: {roomName:string;date:string;status:string}[];
  progress?: ReturnType<typeof sharedProgress>;
  classrooms?: CenterRoomSummary[];
};
export type ConsentResponse = {
  kind: ConsentKind;
  view: "incoming" | "outgoing";
  links: ConsentLink[];
};
