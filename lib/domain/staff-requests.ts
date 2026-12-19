import type {AccountRole} from "../roles.ts";

export type RequestedStaffRole="instructor"|"admin";
export type StaffRequestStatus="pending"|"approved"|"declined"|"cancelled";
export type StaffAccessRequest={
  /** Stable identity of this request generation (absent on older records). */
  requestId?:string;
  role:RequestedStaffRole;
  status:StaffRequestStatus;
  requestedAt:string;
  decidedAt?:string;
  decidedBy?:string;
  correction?:string;
  response?:string;
  disputedReviewer?:string;
  previous?:{at:string;by:string;note:string}[];
};
export function canRequestStaffRole(current:AccountRole,role:unknown):role is RequestedStaffRole{
  return current==="student"
    ? role==="instructor"||role==="admin"
    : current==="instructor"&&role==="admin";
}
export function newStaffRequest(role:RequestedStaffRole,now:string):StaffAccessRequest{
  if(role!=="admin"&&role!=="instructor")throw new TypeError("Unsupported staff role.");
  if(!Number.isFinite(Date.parse(now)))throw new TypeError("Invalid request timestamp.");
  return {role,status:"pending",requestedAt:now};
}
export function decideStaffRequest(
  record:StaffAccessRequest,
  decision:"approved"|"declined"|"cancelled",
  now:string,
  actorId?:string,
):StaffAccessRequest{
  if(record.status!=="pending")throw new Error("This request is no longer pending.");
  if(!Number.isFinite(Date.parse(now)))throw new TypeError("Invalid decision timestamp.");
  if(decision!=="cancelled"&&!actorId)throw new TypeError("A verified administrator is required.");
  return {...record,status:decision,decidedAt:now,...(actorId?{decidedBy:actorId}:{})};
}

/** A review is valid only for the exact pending request seen by the reviewer.
 * Read checks alone are insufficient: CAS retries must check this identity too.
 */
export type StaffRequestReview={
  role:RequestedStaffRole;
  requestedAt:string;
  requestId?:string;
};
export function parseStaffRequestReview(value: unknown): StaffRequestReview | null {
  if (!value || typeof value !== "object") return null;
  const { expectedRole, expectedRequestedAt, expectedRequestId } = value as Record<string, unknown>;
  if (
    (expectedRole !== "admin" && expectedRole !== "instructor") ||
    typeof expectedRequestedAt !== "string" ||
    !Number.isFinite(Date.parse(expectedRequestedAt)) ||
    (expectedRequestId !== undefined &&
      (typeof expectedRequestId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expectedRequestId)))
  ) return null;
  return { role: expectedRole, requestedAt: expectedRequestedAt, requestId: expectedRequestId };
}
export function matchesReviewedStaffRequest(
  current:StaffAccessRequest|null,
  expected:StaffRequestReview,
):boolean {
  return Boolean(current?.status==="pending" &&
    current.role===expected.role &&
    current.requestedAt===expected.requestedAt &&
    current.requestId===expected.requestId);
}

