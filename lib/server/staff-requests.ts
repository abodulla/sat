import "server-only";
import {randomUUID} from "node:crypto";
import {kvGet,kvSetNX,kvCompareAndSet} from "./storage";
import {retryAtomicUpdate} from "../domain/atomic-update";
import {accountBucket,ACCOUNT_INDEX_BUCKETS,includeAccountRef,type AccountIndexEntry} from "../domain/account-directory";
import {newStaffRequest,decideStaffRequest,matchesReviewedStaffRequest,type StaffRequestReview,type RequestedStaffRole,type StaffAccessRequest} from "../domain/staff-requests";
import {ApplicationError} from "./errors";
import {resolvedAccountRole,type Account} from "./auth/accounts";

const requestKey=(id:string)=>"staff-request:"+id;
const indexKey=(bucket:string)=>"staff-requests-index:v1:"+bucket;
export async function readStaffRequest(id:string):Promise<StaffAccessRequest|null>{
  return kvGet<StaffAccessRequest>(requestKey(id));
}
async function indexRequest(id:string,createdAt:string){
  const key=indexKey(accountBucket(id));
  await retryAtomicUpdate<AccountIndexEntry[],boolean>(
    ()=>kvGet<AccountIndexEntry[]>(key),
    existing=>includeAccountRef(existing,{id,createdAt}),
    (old,next)=>old===null?kvSetNX(key,next):kvCompareAndSet(key,old,next),
  );
}
export async function submitStaffRequest(id:string,role:RequestedStaffRole){
  const now=new Date().toISOString();
  await indexRequest(id,now);
  return retryAtomicUpdate<StaffAccessRequest,StaffAccessRequest>(
    ()=>readStaffRequest(id),
    old=>{
      if(old?.status==="pending")return {result:old};
      const next={...newStaffRequest(role,now),requestId:randomUUID()};
      return {result:next,next};
    },
    (old,next)=>old===null?kvSetNX(requestKey(id),next):kvCompareAndSet(requestKey(id),old,next),
  );
}
export async function markStaffRequest(
  id:string,decision:"approved"|"declined"|"cancelled",actorId?:string,
  expected?:StaffRequestReview,
){
  return retryAtomicUpdate<StaffAccessRequest,StaffAccessRequest|null>(
    ()=>readStaffRequest(id),
    old=>{
      if(expected && !matchesReviewedStaffRequest(old,expected))
        throw new ApplicationError(
          "This staff request changed since review. Refresh the approval queue.",409);
      if(!old||old.status!=="pending")return {result:old};
      const next=decideStaffRequest(old,decision,new Date().toISOString(),actorId);
      return {result:next,next};
    },
    (old,next)=>old!==null?kvCompareAndSet(requestKey(id),old,next):Promise.resolve(false),
  );
}
export type PendingStaffRequest={
  id:string;email:string;name:string;currentRole:string;
  requestId?:string;
  requestedRole:RequestedStaffRole;requestedAt:string;
};
/** Bounded review queue for the beta; does not expose private study data. */
export async function listPendingStaffRequests(canManageAdmins:boolean){
  const shards=await Promise.all(ACCOUNT_INDEX_BUCKETS.map(bucket=>kvGet<AccountIndexEntry[]>(indexKey(bucket))));
  const refs=shards.flatMap(shard=>shard??[])
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  // An indexed beta queue: process a bounded number of IDs, report truncation.
  const inspected=refs.slice(0,250);
  const candidates=await Promise.all(inspected.map(async({id})=>{
    const request=await readStaffRequest(id);
    if(!request||request.status!=="pending"||
      (request.role==="admin"&&!canManageAdmins))return null;
    const account=await kvGet<Account>("user:"+id);
    if(!account)return null;
    const currentRole=await resolvedAccountRole(account);
    if(currentRole===request.role||currentRole==="admin")return null;
    return {id,email:account.email,name:account.name,currentRole,
      requestId:request.requestId,
      requestedRole:request.role,requestedAt:request.requestedAt} satisfies PendingStaffRequest;
  }));
  const pending=candidates.flatMap(record=>record===null?[]:[record])
    .sort((a,b)=>b.requestedAt.localeCompare(a.requestedAt));
  return {requests:pending.slice(0,25),hasMore:pending.length>25||refs.length>250,
    note:"Pending requests are shown only to authorized administrators. Only the primary admin can approve administrator access."};
}
