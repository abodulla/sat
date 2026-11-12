/** Small private account index. It never contains email addresses or password hashes. */
export type AccountIndexEntry = { id:string; createdAt:string };
export const ACCOUNT_INDEX_BUCKETS="0123456789abcdef".split("");
export const MAX_ACCOUNTS_PER_BUCKET=2048;
export function accountBucket(id:string):string {
  if(!/^[a-f0-9]{8}-[a-f0-9-]{27,36}$/i.test(id))
    throw new TypeError("Invalid account identifier.");
  return id[0].toLowerCase();
}
export function includeAccountRef(
  current:readonly AccountIndexEntry[]|null,
  entry:AccountIndexEntry,
):{result:boolean;next?:AccountIndexEntry[]} {
  const prior=current??[];
  if(prior.some(item=>item.id===entry.id))return {result:false};
  if(prior.length>=MAX_ACCOUNTS_PER_BUCKET)
    throw new RangeError("Account index bucket is full. Migration to indexed database required.");
  return {result:true,next:[...prior,entry]};
}
export function paginateAccountRefs(
  refs:readonly AccountIndexEntry[],page:number,pageSize=10,
){
  if(!Number.isInteger(page)||page<0||page>10000)
    throw new RangeError("Invalid directory page.");
  if(!Number.isInteger(pageSize)||pageSize<1||pageSize>25)
    throw new RangeError("Invalid directory page size.");
  const sorted=[...refs].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id));
  const start=page*pageSize;
  return {page,refs:sorted.slice(start,start+pageSize),totalIndexed:sorted.length,hasMore:sorted.length>start+pageSize};
}
