import {NextRequest} from 'next/server';
import {cloudEnabled,kvGet,kvSet,kvSetNX,makePasswordHash,checkPassword,randomId,establishSession,loggedInAccount,dropSession,publicAccount,Account,getWorkspace,rateLimited,hashToken,ensureAccountRole} from '@/lib/cloud';
import {requestedRole,normalizeInstructorInvitation} from '@/lib/roles';
import {createHash,timingSafeEqual} from 'node:crypto';
import {body,fail,json,sameOrigin} from '@/lib/http';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Only the administrator can set INSTRUCTOR_INVITE_CODE on the server.
function validInstructorCode(value:unknown):boolean{
 const configured=normalizeInstructorInvitation(process.env.INSTRUCTOR_INVITE_CODE);
 const supplied=normalizeInstructorInvitation(value);
 if(!configured||configured.length<12||!supplied||supplied.length>128)return false;
 return timingSafeEqual(createHash('sha256').update(supplied).digest(),createHash('sha256').update(configured).digest());
}


export async function GET(req:NextRequest,{params}:{params:Promise<{action:string}>}){
 const {action}=await params;if(action!=='me')return fail('Not found.',404);
 try{const account=await loggedInAccount();return account?json({user:publicAccount(account),data:await getWorkspace(account.id)}):json({user:null,cloudEnabled});}
 catch{return fail('Could not connect to your cloud workspace.',503);}
}
export async function POST(req:NextRequest,{params}:{params:Promise<{action:string}>}){
 const {action}=await params;
 if(!sameOrigin(req))return fail('Request verification failed.',403);
 if(action==='logout'){try{await dropSession();return json({ok:true});}catch{return fail('Sign-out failed. Please retry.',503);}}
 if(action==='activate-instructor'){
  try{
   const account=await loggedInAccount();if(!account)return fail('Sign in before activating instructor access.',401);
   if(account.role==='instructor')return json({user:publicAccount(account)});
   const input=await body(req);
   if(!validInstructorCode(input.instructorCode))return fail('Invalid instructor invitation code. Use the instructor code in Settings, not a classroom join code. Check for typing errors.',403);
   const upgraded:Account={...account,role:'instructor'};
   await kvSet(`user:${account.id}`,upgraded);
   return json({user:publicAccount(upgraded)});
  }catch{return fail('Unable to activate instructor access.',503);}
 }
 if(!['login','register'].includes(action))return fail('Not found.',404);
 if(!cloudEnabled)return fail('Accounts are temporarily unavailable. Please use the local workspace.',503);
 try{
  const input=await body(req);const email=String(input.email??'').trim().toLowerCase();const password=String(input.password??'');
  const ip=req.headers.get('x-real-ip')||req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown';
  if(await rateLimited(`ip:${hashToken(ip)}:${action}`,action==='register'?8:20,900))return fail('Too many attempts. Please try later.',429);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>180)return fail('Enter a valid email address.');
  if(password.length<8||password.length>128)return fail('Password must contain 8–128 characters.');
  if(action==='register'){
   const name=String(input.name??'').trim();if(name.length<2||name.length>60)return fail('Name must contain 2–60 characters.');
   const role=requestedRole(input.role);
   if(!role)return fail('Choose a valid account type.');
   if(role==='instructor'){
    if(!process.env.INSTRUCTOR_INVITE_CODE)return fail('Instructor registrations are not configured. Contact the site administrator.',503);
    if(!validInstructorCode(input.instructorCode))return fail('Invalid instructor invitation code. Use the instructor code in Settings, not a classroom join code. Check for typing errors.',403);
   }
   const id=randomId();const account:Account={id,name,email,createdAt:new Date().toISOString(),passwordHash:makePasswordHash(password),role};
   if(!await kvSetNX(`email:${hashToken(email)}`,id))return fail('This email already has an account. Sign in and use Settings → Activate instructor access rather than registering again.',409);
   await kvSet(`user:${id}`,account);await establishSession(id);
   return json({user:publicAccount(account),data:await getWorkspace(id)},201);
  }
  const id=await kvGet<string>(`email:${hashToken(email)}`);const account=id?await kvGet<Account>(`user:${id}`):null;
  if(!account||!checkPassword(password,account.passwordHash))return fail('Email or password is incorrect.',401);
  const upgraded=await ensureAccountRole(account);await establishSession(upgraded.id);return json({user:publicAccount(upgraded),data:await getWorkspace(upgraded.id)});
 }catch(e){return fail(e instanceof Error?e.message:'Authentication unavailable.',503);}
}
