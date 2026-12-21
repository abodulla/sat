import "server-only";
import {kvGet,kvSetNX,kvCompareAndSet} from "./storage";
import {retryAtomicUpdate} from "../domain/atomic-update";
import {accountBucket,ACCOUNT_INDEX_BUCKETS,includeAccountRef,paginateAccountRefs,type AccountIndexEntry} from "../domain/account-directory";
import {publicAccount,resolvedAccountRole,type Account} from "./auth/accounts";
import type {AccountRole} from "../roles";

const directoryKey=(bucket:string)=>"account-directory:v1:"+bucket;
const roleDirectoryKey=(role:AccountRole,bucket:string)=>
  "account-directory-role:v1:"+role+":"+bucket;
async function addDirectoryEntry(key:string,entry:AccountIndexEntry){
  await retryAtomicUpdate<AccountIndexEntry[],boolean>(
    ()=>kvGet<AccountIndexEntry[]>(key),
    existing=>includeAccountRef(existing,entry),
    (previous,next)=>previous===null?kvSetNX(key,next):kvCompareAndSet(key,previous,next),
  );
}
/** Idempotent; updates small private shards via provider conditional writes. */
export async function indexAccountForAdmin(account:Account){
  const entry={id:account.id,createdAt:account.createdAt};
  const bucket=accountBucket(account.id);
  await addDirectoryEntry(directoryKey(bucket),entry);
  // Role indexes make the admin's center directory practical without scanning
  // every account. Stale role entries are filtered against the live account.
  const role=await resolvedAccountRole(account);
  await addDirectoryEntry(roleDirectoryKey(role,bucket),entry);
}
async function loadPublicAccount(item:AccountIndexEntry){
  const account=await kvGet<Account>("user:"+item.id);
  if(!account)return null;
  const role=await resolvedAccountRole(account);
  return publicAccount(account,role);
}
export async function listAdminAccounts(page:number,limit=10){
  const shards=await Promise.all(ACCOUNT_INDEX_BUCKETS.map(bucket=>kvGet<AccountIndexEntry[]>(directoryKey(bucket))));
  const snapshot=paginateAccountRefs(shards.flatMap(shard=>shard??[]),page,limit);
  const users=await Promise.all(snapshot.refs.map(loadPublicAccount));
  return {page:snapshot.page,limit,users:users.filter(user=>user!==null),
    hasMore:snapshot.hasMore,totalIndexed:snapshot.totalIndexed,
    note:"Directory contains accounts registered or signed in since indexing was enabled. Older accounts may require exact-email lookup or sign-in before appearing."};
}
/** Role-filtered private directory. Live roles are rechecked to ignore stale index entries. */
export async function listAdminAccountsByRole(role:AccountRole,page:number,limit=10){
  const shards=await Promise.all(ACCOUNT_INDEX_BUCKETS.map(bucket=>
    kvGet<AccountIndexEntry[]>(roleDirectoryKey(role,bucket))));
  const refs=shards.flatMap(shard=>shard??[])
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  const matching:Awaited<ReturnType<typeof loadPublicAccount>>[]=[];
  for(let offset=0;offset<refs.length;offset+=40){
    const batch=await Promise.all(refs.slice(offset,offset+40).map(loadPublicAccount));
    matching.push(...batch.filter(user=>user?.role===role));
  }
  const snapshot=paginateAccountRefs(matching.flatMap(user=>user?[{id:user.id,createdAt:user.createdAt}]:[]),page,limit);
  const byId=new Map(matching.filter((user):user is NonNullable<typeof user>=>user!==null).map(user=>[user.id,user]));
  return {page:snapshot.page,limit,users:snapshot.refs.flatMap(item=>{const user=byId.get(item.id);return user?[user]:[];}),
    hasMore:snapshot.hasMore,totalIndexed:snapshot.totalIndexed,
    note:"Only indexed accounts with this verified role are shown. Older accounts appear after their next sign-in or an administrator exact-email lookup."};
}
