import "server-only";
import {kvGet,kvSetNX,kvCompareAndSet} from "./storage";
import {retryAtomicUpdate} from "../domain/atomic-update";
import {accountBucket,ACCOUNT_INDEX_BUCKETS,includeAccountRef,paginateAccountRefs,type AccountIndexEntry} from "../domain/account-directory";
import {publicAccount,resolvedAccountRole,type Account} from "./auth/accounts";

const directoryKey=(bucket:string)=>"account-directory:v1:"+bucket;
/** Idempotent; updates one small shard via provider conditional writes. */
export async function indexAccountForAdmin(account:Account){
  const key=directoryKey(accountBucket(account.id));
  await retryAtomicUpdate<AccountIndexEntry[],boolean>(
    ()=>kvGet<AccountIndexEntry[]>(key),
    existing=>includeAccountRef(existing,{id:account.id,createdAt:account.createdAt}),
    (previous,next)=>previous===null?kvSetNX(key,next):kvCompareAndSet(key,previous,next),
  );
}
export async function listAdminAccounts(page:number,limit=10){
  const shards=await Promise.all(ACCOUNT_INDEX_BUCKETS.map(bucket=>kvGet<AccountIndexEntry[]>(directoryKey(bucket))));
  const snapshot=paginateAccountRefs(shards.flatMap(shard=>shard??[]),page,limit);
  const users=await Promise.all(snapshot.refs.map(async item=>{
    const account=await kvGet<Account>("user:"+item.id);
    return account?publicAccount(account,await resolvedAccountRole(account)):null;
  }));
  return {page:snapshot.page,limit,users:users.filter(user=>user!==null),
    hasMore:snapshot.hasMore,totalIndexed:snapshot.totalIndexed,
    note:"Directory contains accounts registered or signed in since indexing began. Older accounts may require exact-email lookup or sign-in before appearing."};
}
