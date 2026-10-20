import 'server-only';
import {createHash,randomBytes,randomUUID,scryptSync,timingSafeEqual} from 'node:crypto';
import {cookies} from 'next/headers';
import {get,put,del} from '@vercel/blob';
import type {Data} from './core';
import {legacyRole} from './roles';
import type {AccountRole} from './roles';

const redisUrl=process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/,'');
const redisToken=process.env.UPSTASH_REDIS_REST_TOKEN;
const useRedis=Boolean(redisUrl&&redisToken);
const useBlob=Boolean(process.env.BLOB_READ_WRITE_TOKEN||(process.env.BLOB_STORE_ID&&process.env.VERCEL_OIDC_TOKEN));
export const cloudEnabled=useRedis||useBlob;
export const cloudProvider=useRedis?'redis':useBlob?'private-blob':'not-configured';
const PREFIX='sat-studio:next:v2:';

type Stored<T>={value:T;expiresAt?:number};
// Blob SDK handles URL escaping itself. Avoid percent escapes in input paths.
const pathFor=(key:string)=>`sat-studio-accounts-v3/${key.replace(/[^a-zA-Z0-9_-]/g,'_')}.json`;
async function redisCommand<T=unknown>(...args:(string|number)[]):Promise<T>{
 if(!useRedis)throw new Error('Cloud storage is not configured.');
 const response=await fetch(redisUrl!,{method:'POST',headers:{Authorization:`Bearer ${redisToken}`,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error('Cloud storage is temporarily unavailable.');
 const result=await response.json() as {result:T,error?:string};
 if(result.error)throw new Error('Cloud storage operation failed.');
 return result.result;
}
async function blobRead<T>(key:string):Promise<T|null>{
 let result;
 try{result=await get(pathFor(key),{access:'private',useCache:false});}
 catch(e){if((e as Error)?.name==='BlobNotFoundError')return null;throw e;}
 if(!result)return null;
 const stored=JSON.parse(await new Response(result.stream).text()) as Stored<T>;
 if(stored.expiresAt&&Date.now()>stored.expiresAt)return null;
 return stored.value;
}
async function blobWrite(key:string,value:unknown,ttlSeconds?:number,onlyIfAbsent=false):Promise<boolean>{
 const wrapped:Stored<unknown>={value,...(ttlSeconds?{expiresAt:Date.now()+ttlSeconds*1000}:{})};
 try{
  await put(pathFor(key),JSON.stringify(wrapped),{access:'private',contentType:'application/json',addRandomSuffix:false,allowOverwrite:!onlyIfAbsent});
  return true;
 }catch(e){
  // Registration uses a no-overwrite operation so two accounts can't claim an email.
  if(onlyIfAbsent&&(/alreadyexists|already.exists|conflict/i).test((e as Error)?.name+' '+(e as Error)?.message))return false;
  throw e;
 }
}
export async function kvGet<T>(key:string):Promise<T|null>{
 if(useRedis){const r=await redisCommand<string|null>('GET',PREFIX+key);return r?JSON.parse(r) as T:null;}
 if(useBlob)return blobRead<T>(key);
 throw new Error('Cloud accounts are not configured.');
}
export async function kvSet(key:string,value:unknown,ttlSeconds?:number){
 if(useRedis){const params:(string|number)[]=['SET',PREFIX+key,JSON.stringify(value)];if(ttlSeconds)params.push('EX',ttlSeconds);await redisCommand(...params);return;}
 if(useBlob){await blobWrite(key,value,ttlSeconds);return;}
 throw new Error('Cloud accounts are not configured.');
}
export async function kvSetNX(key:string,value:unknown){
 if(useRedis)return (await redisCommand<string|null>('SET',PREFIX+key,JSON.stringify(value),'NX'))==='OK';
 if(useBlob)return blobWrite(key,value,undefined,true);
 throw new Error('Cloud accounts are not configured.');
}
export async function kvDel(key:string){
 if(useRedis){await redisCommand('DEL',PREFIX+key);return;}
 if(useBlob){await del(pathFor(key));return;}
 throw new Error('Cloud accounts are not configured.');
}
export async function rateLimited(key:string,max:number,windowSeconds:number){
 if(useRedis){const count=await redisCommand<number>('INCR',PREFIX+'throttle:'+key);if(count===1)await redisCommand('EXPIRE',PREFIX+'throttle:'+key,windowSeconds);return count>max;}
 if(useBlob){const k='throttle:'+key;const prior=await kvGet<{count:number;until:number}>(k);const now=Date.now();const next=prior&&prior.until>now?{count:prior.count+1,until:prior.until}:{count:1,until:now+windowSeconds*1000};await kvSet(k,next,windowSeconds);return next.count>max;}
 return true;
}
export function randomId(){return randomUUID();}
export function hashToken(value:string){return createHash('sha256').update(value).digest('hex');}
export function makePasswordHash(password:string){const salt=randomBytes(16).toString('hex');return `${salt}:${scryptSync(password,salt,64).toString('hex')}`;}
export function checkPassword(password:string,hash:string){try{const [salt,digest]=hash.split(':');const expected=Buffer.from(digest,'hex'),actual=scryptSync(password,salt,64);return expected.length===actual.length&&timingSafeEqual(expected,actual);}catch{return false;}}
export type Account={id:string;email:string;name:string;passwordHash:string;createdAt:string;role?:AccountRole};
export type PublicAccount=Omit<Account,'passwordHash'> & {role:AccountRole};
export function publicAccount(account:Account):PublicAccount{const {passwordHash:_hash,...safe}=account;return {...safe,role:account.role??'student'};}
export const SESSION_AGE=60*60*24*7;
export async function establishSession(userId:string){const value=randomBytes(32).toString('base64url');await kvSet(`session:${hashToken(value)}`,userId,SESSION_AGE);(await cookies()).set('sat_session_next',value,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:SESSION_AGE});}
/** Upgrade pre-role accounts in place. All existing scores and class records remain untouched. */
export async function ensureAccountRole(account:Account):Promise<Account>{
 if(account.role==='student'||account.role==='instructor')return account;
 const ids=(await kvGet<string[]>(`academy-index:${account.id}`))??[];
 const rooms=await Promise.all(ids.map(id=>kvGet<{teacherId:string}>(`academy-room:${id}`)));
 const role=legacyRole(rooms.some(room=>room?.teacherId===account.id));
 const updated={...account,role};
 await kvSet(`user:${account.id}`,updated);
 return updated;
}
export async function loggedInAccount():Promise<Account|null>{if(!cloudEnabled)return null;const value=(await cookies()).get('sat_session_next')?.value;if(!value)return null;const userId=await kvGet<string>(`session:${hashToken(value)}`);if(!userId)return null;const account=await kvGet<Account>(`user:${userId}`);return account?ensureAccountRole(account):null;}
export async function dropSession(){const store=await cookies();const value=store.get('sat_session_next')?.value;if(value&&cloudEnabled)await kvDel(`session:${hashToken(value)}`);store.delete('sat_session_next');}
export async function getWorkspace(userId:string):Promise<Data>{const {emptyData}=await import('./core');return (await kvGet<Data>(`workspace:${userId}`))??emptyData();}
export async function saveWorkspace(userId:string,workspace:Data){await kvSet(`workspace:${userId}`,workspace);}
export async function checkStorage(){if(!cloudEnabled)return false;await kvGet('health:auth');return true;}
