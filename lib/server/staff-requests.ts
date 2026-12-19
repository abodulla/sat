import "server-only";
import {indexDecisionAccount} from "./permission-history";
import {permissionEvent} from "../domain/permissions";
import {candidateInvitation,approvalRequired} from "./admin-invitations";
import {randomUUID} from "node:crypto";
import {kvGet,kvSetNX,kvCompareAndSet} from "./storage";
import {retryAtomicUpdate} from "../domain/atomic-update";
import {accountBucket,ACCOUNT_INDEX_BUCKETS,includeAccountRef,type AccountIndexEntry} from "../domain/account-directory";
import {canRequestStaffRole,newStaffRequest,decideStaffRequest,matchesReviewedStaffRequest,type StaffRequestReview,type RequestedStaffRole,type StaffAccessRequest} from "../domain/staff-requests";
import {ApplicationError} from "./errors";
import {resolvedAccountRole,type Account} from "./auth/accounts";

const accountKey=(id:string)=>"user:"+id;
const indexKey=(bucket:string)=>"staff-requests-index:v1:"+bucket;
export function accountStaffRequest(account: Account): Promise<StaffAccessRequest | null> {
  return account.staffRequest
    ? Promise.resolve(account.staffRequest)
    : kvGet<StaffAccessRequest>("staff-request:" + account.id);
}
export async function readStaffRequest(id:string):Promise<StaffAccessRequest|null>{
  const account = await kvGet<Account>(accountKey(id));
  return account ? accountStaffRequest(account) : null;
}
async function indexRequest(id:string,createdAt:string){
  const key=indexKey(accountBucket(id));
  await retryAtomicUpdate<AccountIndexEntry[],boolean>(
    ()=>kvGet<AccountIndexEntry[]>(key),
    existing=>includeAccountRef(existing,{id,createdAt}),
    (old,next)=>old===null?kvSetNX(key,next):kvCompareAndSet(key,old,next),
  );
}
export async function submitStaffRequest(
  id:string,
  role:RequestedStaffRole,
  { fromRegistration = false, invitation, revision, response, dispute }: {revision?:unknown;response?:unknown;dispute?:unknown;fromRegistration?:boolean;invitation?:unknown} = {},
){
  const now=new Date().toISOString();
  await indexRequest(id,now);
  return retryAtomicUpdate<Account,StaffAccessRequest|null>(
    ()=>kvGet<Account>(accountKey(id)),
    async account=>{
      if(!account)throw new ApplicationError("Account unavailable.",404);
      const current=await accountStaffRequest(account);
      if(fromRegistration&&account.requestedAccessRole!==role)return {result:current};
      const eligible=canRequestStaffRole(await resolvedAccountRole(account),role);
      if(!eligible&&!fromRegistration)
        throw new ApplicationError("This role cannot be requested from your current account.",403);
      if(current?.status==="pending"&&!fromRegistration)return {result:current};
      const next={...account};
      if(fromRegistration)delete next.requestedAccessRole;
      if(eligible&&current?.status!=="pending")
        next.staffRequest={...newStaffRequest(role,now),requestId:randomUUID()};
      if (role==="instructor" && !fromRegistration && next.staffRequest) {
        if (revision !== undefined && revision !== current?.requestId)
          throw new ApplicationError("Reload the current application.",409);
        if (current?.role==="instructor" && current.correction) {
          if (revision !== current.requestId || typeof response !== "string" ||
              response.trim().length < 5 || response.length > 400)
            throw new ApplicationError("Respond to the requested changes in 5–400 characters.",400);
          next.staffRequest.response=response.trim();
          next.staffRequest.previous=[...(current.previous??[]),
            {at:current.decidedAt!,by:current.decidedBy!,note:current.correction}].slice(-10);
          if(dispute===true) next.staffRequest.disputedReviewer=current.decidedBy;
        }
      }
      if(role==="admin"&&approvalRequired(account)){
        const invite=await candidateInvitation(account);
        if(!invite||invite.id!==invitation||!next.staffRequest?.requestId)throw new ApplicationError("Accept a current internal invitation first.",403);
        next.adminInvitation={...account.adminInvitation!,request:next.staffRequest.requestId};
      }
      return {result:next.staffRequest??current,next};
    },
    (old,next)=>old!==null?kvCompareAndSet(accountKey(id),old,next):Promise.resolve(false),
  );
}
export async function markStaffRequest(
  id:string,decision:"declined"|"cancelled",actorId?:string,
  expected?:StaffRequestReview, correction?:string, reason?:string,
){
  await indexDecisionAccount(id);
  return retryAtomicUpdate<Account,StaffAccessRequest|null>(
    ()=>kvGet<Account>(accountKey(id)),
    async account=>{
      const current=account?await accountStaffRequest(account):null;
      if(expected && !matchesReviewedStaffRequest(current,expected))
        throw new ApplicationError(
          "This staff request changed since review. Refresh the approval queue.",409);
      if(!account||current?.status!=="pending")return {result:current};
      if (actorId && decision!=="cancelled" && (actorId===id || actorId===current.disputedReviewer))
        throw new ApplicationError("A different reviewer must decide this dispute.",403);
      const staffRequest=decideStaffRequest(current,decision,new Date().toISOString(),actorId);
      if(correction) staffRequest.correction=correction;
      const cancelled=decision==="cancelled";
      const event=permissionEvent(actorId??id,"Account "+id.slice(0,12),
        current.role+" application"+(correction?" corrections":""),
        cancelled?"Withdrawn":correction?"Modified":"Denied",
        correction||reason||(cancelled?"Applicant withdrew request":"Staff request declined"),
        Date.parse(staffRequest.decidedAt!));
      const staffDecisions=[{primaryOnly:current.role==="admin",event},...(account.staffDecisions??[])].slice(0,40);
      return {result:staffRequest,next:{...account,staffRequest,staffDecisions}};
    },
    (old,next)=>old!==null?kvCompareAndSet(accountKey(id),old,next):Promise.resolve(false),
  );
}
export type PendingStaffRequest={
  id:string;email:string;name:string;currentRole:string;
  requestId?:string;
  professionalDetails?:string[]; response?:string; disputed?:boolean; priorNote?:string;
  requestedRole:RequestedStaffRole;requestedAt:string;
};
/** Recheck each request and its current account role on every queue read. */
async function pendingStaffRequest(id: string, canManageAdmins: boolean) {
  const account = await kvGet<Account>(accountKey(id));
  if (!account || account.suspended) return null;
  const request = await accountStaffRequest(account);
  if (!request || request.status !== "pending" ||
      (request.role === "admin" && !canManageAdmins)) return null;
  const currentRole = await resolvedAccountRole(account);
  if (currentRole === request.role || currentRole === "admin") return null;
  return {
    ...(request.role==="instructor" && account.setup?.role==="instructor"
      ? {professionalDetails:[account.setup.organization,account.setup.specialty,account.setup.qualification,account.setup.preference].filter((text):text is string=>Boolean(text))}
      : {}),
    response:request.response, disputed:Boolean(request.disputedReviewer), priorNote:request.previous?.at(-1)?.note,
    id, email: account.email, name: account.name, currentRole,
    requestId: request.requestId, requestedRole: request.role, requestedAt: request.requestedAt,
  } satisfies PendingStaffRequest;
}

const PAGE_SIZE = 25;
const SCAN_LIMIT = 250;

export async function listPendingStaffRequests(canManageAdmins: boolean, offset = 0) {
  const shards = await Promise.all(
    ACCOUNT_INDEX_BUCKETS.map(bucket => kvGet<AccountIndexEntry[]>(indexKey(bucket))),
  );
  const refs = shards.flatMap(shard => shard ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
  const requests: PendingStaffRequest[] = [];
  const end = Math.min(refs.length, offset + SCAN_LIMIT);
  let position = offset;
  while (position < end && requests.length < PAGE_SIZE) {
    // Size each batch to the remaining slots so no eligible records are skipped.
    const next = Math.min(end, position + PAGE_SIZE - requests.length);
    const candidates = await Promise.all(
      refs.slice(position, next).map(({ id }) => pendingStaffRequest(id, canManageAdmins)),
    );
    for (const candidate of candidates) if (candidate) requests.push(candidate);
    position = next;
  }
  return {
    requests,
    hasMore: position < refs.length,
    nextOffset: position < refs.length ? position : null,
    note: "Only the primary administrator can approve administrator access.",
  };
}
