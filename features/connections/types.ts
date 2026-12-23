import type {
  ConsentKind,
  sharedProgress, GuardianPermissions, SharingEvent, SharingExpiry,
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
  expires?:SharingExpiry;
  history?:SharingEvent[];
  reminderDue?:boolean;
  scoreReminder?:number;
  classDates?:{room:string;title:string;startsAt:string}[];
  updates?:{id:string;title:string;body:string;at:string}[];
  attendance?: {roomName:string;date:string;status:string}[];
  progress?: ReturnType<typeof sharedProgress>;
  classrooms?: CenterRoomSummary[];
};
export type ConsentResponse = {
  kind: ConsentKind;
  view: "incoming" | "outgoing";
  links: ConsentLink[];
  serverTime:number;
};
