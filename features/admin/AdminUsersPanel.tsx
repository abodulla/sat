"use client";
import {fileDownload} from "@/lib/client/download";
import {DateInput} from "@/components/molecules/DateInput";
import {accountAction} from "@/lib/domain/admin-activity";
import { displayDateTime } from "@/lib/client/format";
import { InternalInvitation } from "./InternalInvitation";
import { useContext,useEffect,useRef,useState, type FormEvent } from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import { AdminDirectoryPanel } from "./AdminDirectoryPanel";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";
import type { AccountRole } from "@/lib/roles";
import { ShieldCheck, UserRoundSearch } from "lucide-react";

const impact={
  export:"Generate a JSON file with account identity, settings, permissions and decisions. Learning records, messages and credentials are excluded.",
  delete:"Permanently remove the login, identity, profile and all access. Prior study, classroom, billing and audit records remain under the old account ID. This cannot be undone.",
  recovery:"Send a one-time link to the verified inbox. Existing sessions end when the owner sets a new password. Sharing permissions stay unchanged."
};
type Sensitive=keyof typeof impact;
const actions = {export:"Export account",delete:"Delete account",suspend:"Suspend access",reinstate:"Restore access",signout:"Sign out all sessions",recovery:"Request password recovery"};
type AdminAudit={reason?:string;outcome?:string;expiresAt?:number;id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;changedFields:(keyof typeof actions|"name"|"role"|"extended-time-approved"|"extended-time-revoked")[]};
type AdminUser={
  id:string; email:string; name:string; createdAt:string;
  staffExpiresAt?:number; suspended?:boolean; revision:string; role:AccountRole;extendedPracticeTime?:boolean;
};
type PendingRoleReview={
  id:string;email:string;name:string;
  previousRole:AccountRole;nextRole:AccountRole;
};
export function AdminUsersPanel({accountId,onOpenApprovals}:{accountId:string|null;onOpenApprovals:()=>void}){
  const ai = useContext(OverviewAI);
  const [invite,setInvite]=useState("");
  const [issuing,setIssuing]=useState(false);
  const [inviteError,setInviteError]=useState("");
  async function issue(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!accountId || issuing) return;
    const form = new FormData(event.currentTarget);
    setIssuing(true);setInvite("");setInviteError("");
    try {
      const {path}=await request<{path:string}>("/api/admin/invitations","POST",Object.fromEntries(form),{accountId,timeoutMs:15000});
      setInvite(location.origin+path);
    } catch(error) {setInviteError((error as Error).message);}
    finally {setIssuing(false);}
  }
  const [email,setEmail]=useState("");
  const [user,setUser]=useState<AdminUser|null>(null);
  const [name,setName]=useState("");
  const [role,setRole]=useState<AccountRole>("student");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [audit,setAudit]=useState<AdminAudit[]>([]);
  const [canManageAdmins,setCanManageAdmins]=useState(false);
  const [directoryRevision,setDirectoryRevision]=useState(0);
  const managerHeading=useRef<HTMLHeadingElement>(null);
  const lookupSequence=useRef(0);
  const [review,setReview]=useState<PendingRoleReview|null>(null);
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  const roleField=useRef<HTMLSelectElement>(null);
  const returnToRole=useRef(false);
  useEffect(()=>{
    if(review)reviewHeading.current?.focus();
    else if(returnToRole.current){
      returnToRole.current=false;
      roleField.current?.focus();
    }
  },[review]);
  const [sensitive,selectAction]=useState<Sensitive>();
  const [reason,setReason]=useState("");
  const [until,setUntil]=useState("");
  const [invalidTime,setInvalidTime]=useState(false);
  const [reviewConfirmation,setReviewConfirmation]=useState("");
  const apply=(value:AdminUser,history:AdminAudit[]=[])=>{
    setUser(value);setReason("");setName(value.name);setRole(value.role);setAudit(history);
  };
  async function loadAccount(targetEmail:string) {
    // A slow prior lookup cannot overwrite a newer selected account.
    const lookupId=++lookupSequence.current;
    selectAction(undefined);setBusy(true);setUser(null);setReview(null);setReviewConfirmation("");
    setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>(
        "/api/admin/users?email="+encodeURIComponent(targetEmail));
      if(lookupId!==lookupSequence.current)return;
      setEmail(result.user.email);
      apply(result.user,result.audit);
      setCanManageAdmins(result.canManageAdmins);
    }catch(err){
      if(lookupId===lookupSequence.current)setError((err as Error).message);
    }finally{
      if(lookupId===lookupSequence.current)setBusy(false);
    }
  }
  async function find(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    await loadAccount(email.trim());
  }
  async function commitChanges(change:PendingRoleReview){
    if(!user||busy||user.id!==change.id)return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>(
        "/api/admin/users","POST",{
          email:change.email,name:change.name,targetAccountId:change.id,revision:user.revision,
          reason:reason.trim()||undefined,
          ...(change.nextRole!==change.previousRole?{staffExpiresAt:until?Date.parse(until):undefined}:{}),
          ...(change.nextRole!==change.previousRole?{role:change.nextRole}:{}),
        },{accountId:accountId??undefined});
      apply(result.user,result.audit);
      setReview(null);setReviewConfirmation("");
      setCanManageAdmins(result.canManageAdmins);
      setDirectoryRevision(r=>r+1);
      setNotice("Account profile and permissions saved.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!user||busy||review)return;
    const change:PendingRoleReview={
      id:user.id,email:user.email,name,
      previousRole:user.role,nextRole:role,
    };
    if(role!==user.role){
      setReview(change);setReason("");setUntil("");setInvalidTime(false);selectAction(undefined);
      setReviewConfirmation("");
      setNotice("");
      return;
    }
    await commitChanges(change);
  }
  async function changeTiming(){
    if(!user||!accountId||busy||review||!confirm((user.extendedPracticeTime?"Revoke":"Approve")+" 50% extra practice time for "+user.email+"? A running extension keeps its original deadline."))return;
    setBusy(true);setError("");setNotice("");
    const seq=++lookupSequence.current;
    try {
      const result=await request<{user:AdminUser;audit:AdminAudit[]}>("/api/admin/users","POST",{
        email:user.email,targetAccountId:user.id,previousExtendedTime:!!user.extendedPracticeTime,extendedPracticeTime:!user.extendedPracticeTime,
      },{accountId});
      if(seq===lookupSequence.current){setUser(result.user);setAudit(result.audit);setNotice("Practice time approval updated.");}
    }catch(err){if(seq===lookupSequence.current)setError((err as Error).message);}
    finally{if(seq===lookupSequence.current)setBusy(false);}
  }
  const requiredReviewWord=review?.nextRole==="admin"?"APPROVE":
    review?.previousRole==="admin"?"REVOKE":null;
  async function confirmLifecycle(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!user||!accountId||!sensitive||busy)return;
    const form=e.currentTarget;
    if(!confirm(actions[sensitive]+" for "+user.email+"? "+impact[sensitive]))return;
    const seq=++lookupSequence.current;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{outcome:string;receipt:string;record?:unknown}>("/api/admin/users","POST",{
        ...Object.fromEntries(new FormData(form)),confirmed:true,lifecycle:sensitive,email:user.email,targetAccountId:user.id,revision:user.revision
      },{accountId,timeoutMs:30000});
      if(seq!==lookupSequence.current)return;
      if(result.record)fileDownload("sat-studio-account.json",JSON.stringify(result.record,null,2),"application/json");
      selectAction(undefined);
      if(sensitive==="delete"){setUser(null);setAudit([]);setEmail("");setDirectoryRevision(r=>r+1);}
      else await loadAccount(user.email);
      setNotice(result.outcome+" · Receipt "+result.receipt);
    }catch(e){if(seq===lookupSequence.current)setError((e as Error).message);}
    finally{form.reset();setBusy(false);}
  }
  async function lifecycle(action:keyof typeof actions){
    if(action==="delete"||action==="export"||action==="recovery"){selectAction(action);setNotice("");return;}
    selectAction(undefined);
    if(!user || !accountId || busy || !confirm(actions[action]+" for "+user.email+"?"))return;
    const note=prompt("Reason for this action (5–240 characters)");
    if(note===null)return;
    const seq=++lookupSequence.current;
    setBusy(true);setError("");setNotice("");
    try{
      await request("/api/admin/users","POST",{email:user.email,targetAccountId:user.id,revision:user.revision,lifecycle:action,reason:note},{accountId});
      if(seq!==lookupSequence.current)return;
      await loadAccount(user.email);
    }catch(e){if(seq===lookupSequence.current)setError((e as Error).message);}
    finally{if(seq===lookupSequence.current)setBusy(false);}
  }
  const protectedAdmin=Boolean(user?.role==="admin"&&!canManageAdmins);
  return <div className="role-dashboard">
    <details className="card">
      <summary>Registration invitation</summary>
      <p>Generate a private, single-use link valid for 48 hours. No email is sent. Instructor access still requires approval.</p>
      <form className="field" onSubmit={issue} onChange={()=>setInvite("")}>
        <label>Invited email<input name="email" type="email" required disabled={issuing} maxLength={180}/></label>
        <label>Invitation role<select name="role" disabled={issuing}>
          <option value="student">Student</option><option value="parent">Parent</option>
          <option value="center">Learning center</option><option value="instructor">Instructor applicant</option>
        </select></label>
        <button type="submit" className="btn secondary" disabled={issuing}>Generate link</button>
        {inviteError && <Alert>{inviteError}</Alert>}
        {invite && <label>Private invitation link<input readOnly value={invite} onFocus={e=>e.target.select()}/></label>}
      </form>
    </details>
    <section className="card" aria-label="Admin account management">
    <div className="card-title">
      <div><h3 ref={managerHeading} tabIndex={-1}><ShieldCheck size={19}/> Manage accounts and staff roles</h3>
        <p className="muted">Find an account to edit its name or review a role change.</p>
      </div>
      <button type="button" className="btn secondary small" onClick={onOpenApprovals}>Review staff requests</button>
    </div>
    <form onSubmit={find} className="field" style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end"}}>
      <div style={{flex:"1 1 240px"}}>
        <label htmlFor="admin-email">Registered email</label>
        <input id="admin-email" type="email" required maxLength={180} value={email}
          onChange={event=>setEmail(event.target.value)} placeholder="student@example.com"/>
      </div>
      <button type="submit" className="btn secondary" disabled={busy}>
        <UserRoundSearch size={17}/> {busy?"Checking…":"Find user"}
      </button>
    </form>
    {error&&<Alert>{error}</Alert>}
    {notice&&<p role="status" className="notice">{notice}</p>}
    {user&&protectedAdmin&&<p className="notice" role="status">Only the primary administrator may modify another administrator account.</p>}
    {user&&user.id===accountId&&!protectedAdmin&&<p className="notice">You cannot change your own access level.</p>}
    {user&&accountId&&user.id!==accountId&&(user.role==="instructor"||user.role==="student")&&<InternalInvitation key={user.id} accountId={accountId} target={user.id} primary={canManageAdmins}/>}
    {user&&<form onSubmit={save} style={{display:"grid",gap:14,marginTop:20}}>
      <div className="range-visual" style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
        <div><strong>{user.email}</strong>
          <p className="muted">Account created {new Date(user.createdAt).toLocaleDateString("en-US")}</p>
        </div>
        <span className="tag">{user.role.toUpperCase()}</span>
      </div>
      <div className="grid two-col">
        <div className="field">
          <label htmlFor="admin-user-name">Display name</label>
          <input id="admin-user-name" minLength={2} maxLength={60} disabled={protectedAdmin||busy||Boolean(review)} required
            value={name} onChange={event=>setName(event.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="admin-user-role">Account role</label>
          <select ref={roleField} id="admin-user-role" value={role} disabled={protectedAdmin||user.id===accountId||busy||Boolean(review)}
            onChange={event=>setRole(event.target.value as AccountRole)}>
            {user.role==="parent" && <option value="parent">Parent</option>}
            {user.role==="center" && <option value="center">Learning center</option>}
            <option value="student">Student</option>
            <option value="instructor">Instructor — approved staff</option>
            {(canManageAdmins||user.role==="admin") && <option value="admin">Administrator — primary approval only</option>}
          </select>
        </div>
      </div>
      {role===user.role&&name!==user.name&&<label className="field">Reason for name change<input minLength={5} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
      <p className="muted" style={{fontSize:12}}>
        Changes to a name or role preserve exam attempts and grades.
        Passwords and personal study records stay private.
      </p>
      <button type="submit" className="btn primary"
        disabled={busy||protectedAdmin||Boolean(review)||(name===user.name&&role===user.role)}>
        <ShieldCheck size={16}/>
        {busy?"Saving…":role!==user.role?"Review role change":"Save user changes"}
      </button>
    </form>}
    {user?.role==="student"&&!review&&<button type="button" className="btn secondary" disabled={busy||!accountId} onClick={()=>void changeTiming()}>
      {user.extendedPracticeTime?"Revoke":"Approve"} 50% extra practice time
    </button>}
    {user&&review&&<section className="card admin-role-review"
      role="region" aria-label="Review account role change">
      <h3 ref={reviewHeading} tabIndex={-1}>Review permission change</h3>
      <p className="muted">Check the account and its new permissions before confirming.</p>
      <dl className="admin-role-review__details">
        <div><dt>Account</dt><dd>{review.email}</dd></div>
        <div><dt>Current role</dt><dd>{review.previousRole}</dd></div>
        <div><dt>New role</dt><dd>{review.nextRole}</dd></div>
      </dl>
      <p className="notice" role="note">
        {review.previousRole === "admin" && "Removing administrator access affects existing sessions. "}
        {review.nextRole === "admin"
          ? "Only the primary administrator can grant access to account management and staff review."
          : review.nextRole === "instructor"
            ? "Instructors can create classrooms, publish assignments and grade enrolled students."
            : "The account will switch to the student workspace and lose its current role permissions."}
      </p>
      <label className="field">Reason for change<input required minLength={5} maxLength={240} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      {review.nextRole!=="student" && <label className="field">Access expires (optional, local time)
        <DateInput withTime value={until} onChange={setUntil} onInvalidChange={setInvalidTime}/></label>}
      {requiredReviewWord&&<div className="field">
        <label htmlFor="admin-review-confirm">
          Type {requiredReviewWord} to confirm this change
        </label>
        <input id="admin-review-confirm" value={reviewConfirmation}
          autoComplete="off" maxLength={12} disabled={busy}
          onChange={e=>setReviewConfirmation(e.target.value)}
          placeholder={requiredReviewWord}/>
      </div>}
      <div className="admin-role-review__actions">
        <button type="button" className="btn ghost" disabled={busy}
          onClick={()=>{
            returnToRole.current=true;
            setReview(null);setReviewConfirmation("");setReason("");
            setRole(user.role);setName(user.name);
          }}>Cancel review</button>
        <button type="button" className="btn primary" disabled={busy||
          reason.trim().length<5||invalidTime||Boolean(requiredReviewWord&&reviewConfirmation!==requiredReviewWord)}
          onClick={()=>void commitChanges(review)}>
          <ShieldCheck size={16}/> {busy?"Saving…":"Confirm role change"}
        </button>
      </div>
    </section>}
    {user&&accountId&&user.id!==accountId&&!protectedAdmin&&!review&&<section>
      {user.staffExpiresAt && <p>Staff access {user.staffExpiresAt<=Date.now()?"expired":"expires"} {displayDateTime(user.staffExpiresAt)}</p>}
      <h3>{user.suspended?"Access suspended":"Account access"}</h3>
      <div className="role-actions">
        {(Object.keys(actions) as (keyof typeof actions)[]).filter(key=>key==="export"||key==="delete"?canManageAdmins:user.suspended?key==="reinstate":key!=="reinstate"&&(key!=="suspend"||user.role!=="center")).map(key=>
          <button key={key} type="button" className="btn secondary small" data-risk={ai && (key==="delete" || key==="suspend") ? key : undefined} disabled={busy} onClick={()=>void lifecycle(key)}>{actions[key]}</button>)}
      </div>
      {sensitive && <form key={sensitive} onSubmit={confirmLifecycle} className="field" data-risk={ai && sensitive==="delete" ? sensitive : undefined}>
        <h4>{actions[sensitive]}</h4>
        <p>{impact[sensitive]}</p>
        <label>Confirm account email<input name="confirmEmail" type="email" autoComplete="off" required/></label>
        <label>Reason or case reference<input name="reason" minLength={5} maxLength={240} required/></label>
        <label>Your administrator password<input name="password" type="password" autoComplete="current-password" required maxLength={128}/></label>
        <div className="role-actions">
          <button className="btn secondary small" type="button" disabled={busy} onClick={()=>selectAction(undefined)}>Cancel</button>
          <button className="btn primary small" disabled={busy}>Confirm {sensitive}</button>
        </div>
      </form>}
      <p>Recovery uses the registered inbox. Only the account holder can set a new password.</p>
    </section>}
    {user&&<section aria-label="Account activity" style={{marginTop:16}}>
      <h3>Recent account changes</h3>
      {audit.length?<div className="role-list" style={{marginTop:12}}>
        {audit.slice(0,10).map(entry=><div className="role-list-item" key={entry.id}>
          <div>
            <strong>{accountAction(entry)}{entry.outcome && " · "+entry.outcome}</strong>
            {entry.reason&&<p>{entry.reason}</p>}
            {entry.expiresAt&&<p>Expiry · {displayDateTime(entry.expiresAt)}</p>}
            <p><time dateTime={entry.at}>{displayDateTime(entry.at)}</time>
              {" · "}Admin {entry.actorId.slice(0,8)}…</p>
          </div>
        </div>)}
      </div>:<p className="muted" style={{marginTop:12}}>No recorded administrative changes for this account.</p>}
    </section>}
  </section>
  <AdminDirectoryPanel revision={directoryRevision} busy={busy} onSelect={targetEmail=>{
    managerHeading.current?.focus();
    setEmail(targetEmail);
    return loadAccount(targetEmail);
  }}/>
  </div>;
}
