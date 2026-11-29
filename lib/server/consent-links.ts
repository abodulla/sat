import "server-only";
import {kvGet,kvSetNX,kvCompareAndSet,rateLimited} from "./storage";
import {hashToken} from "./auth/credentials";
import {retryAtomicUpdate} from "../domain/atomic-update";
import {ApplicationError} from "./errors";
import {
  canApproveConsent,canRequestConsent,MAX_LINKS,nextConsentStatus,
  parentProgressSummary,
  type ConsentIndexEntry,type ConsentKind,type ConsentRecord,
} from "../domain/consent-links";
import type {Account} from "./auth/accounts";
import {platformLoginUrl,sendPlatformEmail} from "./auth/email-verification";
import {getWorkspace} from "./workspaces";
import {getRoomForUser,userClassrooms} from "../classrooms";

const key=(kind:ConsentKind,targetId:string)=>"consent-links:v1:"+kind+":"+targetId;
const indexKey=(kind:ConsentKind,actorId:string)=>"consent-requests:v1:"+kind+":"+actorId;
const allowedId=(value:unknown):value is string=>
  typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(value);
const normalizeEmail=(value:unknown)=>typeof value==="string"
  ?value.trim().toLowerCase():"";
const validEmail=(value:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)&&value.length<=180;
function isRequester(kind:ConsentKind,role:string){
  return kind==="parent"?role==="parent":role==="center";
}
function isTarget(kind:ConsentKind,role:string){
  return canApproveConsent(kind,role);
}
async function updateList<T,R>(keyName:string,change:(items:T[])=>{next?:T[];result:R}){
  return retryAtomicUpdate<T[],R>(
    ()=>kvGet<T[]>(keyName),
    old=>change(old??[]),
    (old,next)=>old===null?kvSetNX(keyName,next):kvCompareAndSet(keyName,old,next),
  );
}
async function accountForId(id:string):Promise<Account|null>{
  return kvGet<Account>("user:"+id);
}
async function approvedLink(kind:ConsentKind,targetId:string,actorId:string){
  const list=await kvGet<ConsentRecord[]>(key(kind,targetId));
  return list?.some(item=>item.actorId===actorId&&item.status==="approved")??false;
}

/** Requester can only address a registered account by email, not by guessed id.
 * On an unknown email we give the same neutral response and keep no target id.
 */
export async function requestConsent(kind:ConsentKind,actor:Account,rawEmail:unknown,ip="unknown"){
  if(!isRequester(kind,actor.role??""))throw new ApplicationError("This account cannot send that invitation.",403);
  const email=normalizeEmail(rawEmail);
  if(!validEmail(email))throw new ApplicationError("Enter a valid email address.",400);
  if(email===actor.email.toLowerCase())throw new ApplicationError("You cannot invite your own account.",400);
  if(await rateLimited("consent-request:"+kind+":"+actor.id,12,86400))
    throw new ApplicationError("Too many requests. Try again later.",429);
  const targetId=await kvGet<string>("email:"+hashToken(email));
  const target=targetId?await accountForId(targetId):null;
  const active=Boolean(target&&canRequestConsent(kind,actor.role??"",target.role??""));
  const at=new Date().toISOString();
  await updateList<ConsentIndexEntry,null>(indexKey(kind,actor.id),old=>{
    const prior=old.find(item=>item.requestedEmail===email);
    // If an invitation was sent before this address had an account,
    // an explicit retry may link it after the account is registered.
    // No approval is implied by updating the request index.
    if(prior&&active&&!prior.targetId)return {
      next:old.map(item=>item.requestedEmail===email
        ?{...item,targetId:target!.id,requestedAt:at}:item),
      result:null,
    };
    if(prior)return {result:null};
    if(old.length>=MAX_LINKS[kind])
      throw new ApplicationError("Your invitation list is full.",400);
    return {next:[...old,{requestedEmail:email,requestedAt:at,
      ...(active?{targetId:target!.id}:{})}],result:null};
  });
  let created=false;
  if(active){
    created=await updateList<ConsentRecord,boolean>(key(kind,target!.id),old=>{
      const prior=old.find(item=>item.actorId===actor.id);
      // A target's refusal is authoritative; sending another request does not
      // undo their decline, revocation or withdrawal.
      if(prior)return {result:false};
      if(old.length>=50)throw new ApplicationError("This account is not accepting new invitations.",400);
      return {next:[...old,{actorId:actor.id,status:"pending",requestedAt:at,updatedAt:at}],result:true};
    });
  }
  if(active&&created){
    try{
      const link=platformLoginUrl();
      const isCenter=kind==="center";
      const subject=isCenter
        ?"A learning center requested access on SAT Studio"
        :"A parent requested SAT progress access";
      const text=isCenter
        ?`A learning center requested permission to view aggregate classroom summaries. Sign in to review or decline this request: ${link} No classroom access is granted until you approve it.`
        :`A parent requested permission to view your SAT progress summary. Sign in to review or decline this request: ${link} No progress access is granted until you approve it.`;
      const html=isCenter
        ?`<p>A learning center requested permission to view aggregate classroom summaries.</p><p><a href="${link}">Sign in to review or decline</a></p><p>No classroom access is granted until you approve it.</p>`
        :`<p>A parent requested permission to view your SAT progress summary.</p><p><a href="${link}">Sign in to review or decline</a></p><p>No progress access is granted until you approve it.</p>`;
      await sendPlatformEmail({to:target!.email,subject,text,html},ip);
    }catch{
      // Delivery is best-effort. The request remains visible in the target
      // workspace and an email failure must never alter consent state.
      console.warn("Consent invitation email was not delivered.");
    }
  }
  return {message:"If that account can receive requests, the invitation will appear in its workspace."};
}

/** Unknown-email invitations disclose no account identity. They can be
 * discarded only by the requester who saved the pending address.
 */
export async function forgetUnavailableConsent(kind:ConsentKind,actor:Account,rawEmail:unknown){
  if(!isRequester(kind,actor.role??""))throw new ApplicationError("Access denied.",403);
  const email=normalizeEmail(rawEmail);
  if(!validEmail(email))throw new ApplicationError("Enter a valid email address.",400);
  return updateList<ConsentIndexEntry,boolean>(indexKey(kind,actor.id),old=>{
    const pending=old.find(item=>item.requestedEmail===email&&!item.targetId);
    if(!pending)return {result:false};
    return {next:old.filter(item=>item!==pending),result:true};
  });
}

/** Target approval and withdrawal both use the same authoritative per-target
 * CAS record. A parent/center can never send an approve instruction.
 */
export async function decideConsent(kind:ConsentKind,actor:Account,input:{
  action:"approve"|"decline"|"revoke"|"withdraw";
  requesterId?:unknown;targetId?:unknown;
}){
  const fromTarget=input.action!=="withdraw";
  if(fromTarget&&!isTarget(kind,actor.role??""))
    throw new ApplicationError("Only the invited student or instructor can decide this request.",403);
  if(!fromTarget&&!isRequester(kind,actor.role??""))
    throw new ApplicationError("Only the requester may withdraw this connection.",403);
  const targetId=fromTarget?actor.id:input.targetId;
  const requesterId=fromTarget?input.requesterId:actor.id;
  if(!allowedId(targetId)||!allowedId(requesterId))
    throw new ApplicationError("Choose a valid connection.",400);
  if(fromTarget){
    const requester=await accountForId(requesterId);
    if(!requester||!isRequester(kind,requester.role??""))
      throw new ApplicationError("The requester is no longer eligible.",403);
  }
  return updateList<ConsentRecord,string>(key(kind,targetId),old=>{
    const prior=old.find(item=>item.actorId===requesterId);
    if(!prior)throw new ApplicationError("Connection was not found.",404);
    let next:ConsentRecord;
    try{next=nextConsentStatus(prior,input.action,new Date().toISOString(),fromTarget);}
    catch{throw new ApplicationError("This invitation has changed. Refresh before trying again.",409);}
    return {next:old.map(item=>item.actorId===requesterId?next:item),result:next.status};
  });
}
export type ParentSummary=ReturnType<typeof parentProgressSummary>;
export type CenterRoomSummary={
  id:string;name:string;instructorName:string;
  students:number;assignments:number;submissions:number;
  events:{id:string;title:string;startsAt:string;kind:string}[];
};
export type ConsentView={
  id:string;email:string;name?:string;status:string;requestedAt:string;
  progress?:ParentSummary;classrooms?:CenterRoomSummary[];
};
/** Retain a deliberately small aggregate surface for center management. No
 * grades, student names, responses, classroom codes or files are included.
 */
async function visibleCenterRooms(teacher:Account,centerId:string):Promise<CenterRoomSummary[]>{
  const list=(await userClassrooms(teacher)).filter(item=>item.role==="teacher").slice(0,30);
  const details=await Promise.all(list.map(async item=>{
    try{
      const {room,role}=await getRoomForUser(item.id,teacher);
      if(role!=="teacher")return null;
      return {
        id:room.id,name:room.name,instructorName:teacher.name,
        students:room.members.length,
        assignments:room.assignments.length,submissions:room.submissions.length,
        events:(room.events??[]).slice(0,30).map(event=>({
          id:event.id,title:event.title,startsAt:event.startsAt,kind:event.kind,
        })),
      } satisfies CenterRoomSummary;
    }catch{return null;}
  }));
  // Always recheck permission after gathering aggregate data. A revoked
  // instructor consent must never leave a stale response visible.
  if(!await approvedLink("center",teacher.id,centerId))return [];
  return details.flatMap(item=>item?[item]:[]);
}

export async function listConsent(kind:ConsentKind,user:Account){
  if(isTarget(kind,user.role??"")){
    const list=(await kvGet<ConsentRecord[]>(key(kind,user.id)))??[];
    const links=await Promise.all(list.slice(-50).map(async item=>{
      const account=await accountForId(item.actorId);
      if(!account||!isRequester(kind,account.role??""))return null;
      return {
        id:account.id,email:account.email,name:account.name,
        status:item.status,requestedAt:item.requestedAt,
      } satisfies ConsentView;
    }));
    return {view:"incoming" as const,kind,links:links.flatMap(item=>item?[item]:[])};
  }
  if(!isRequester(kind,user.role??""))
    throw new ApplicationError("This connection workspace is not available to your role.",403);
  const list=(await kvGet<ConsentIndexEntry[]>(indexKey(kind,user.id)))??[];
  const links=await Promise.all(list.map(async entry=>{
    if(!entry.targetId)return {
      id:"",email:entry.requestedEmail,status:"unavailable",requestedAt:entry.requestedAt,
    } satisfies ConsentView;
    const target=await accountForId(entry.targetId);
    if(!target||!isTarget(kind,target.role??""))return null;
    const current=(await kvGet<ConsentRecord[]>(key(kind,target.id)))?.find(
      item=>item.actorId===user.id);
    if(!current)return null;
    const base={id:target.id,email:entry.requestedEmail,
      status:current.status,requestedAt:current.requestedAt};
    if(current.status!=="approved")return base satisfies ConsentView;
    if(kind==="parent"){
      const data=await getWorkspace(target.id);
      // A different browser might have revoked the consent during the read.
      if(!await approvedLink(kind,target.id,user.id))return null;
      return {...base,name:target.name,progress:parentProgressSummary(data)} satisfies ConsentView;
    }
    const classrooms=await visibleCenterRooms(target,user.id);
    if(!await approvedLink(kind,target.id,user.id))return null;
    return {...base,name:target.name,classrooms} satisfies ConsentView;
  }));
  return {view:"outgoing" as const,kind,links:links.flatMap(item=>item?[item]:[])};
}
