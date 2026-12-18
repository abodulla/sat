"use client";
import { InternalInvitation } from "./InternalInvitation";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useRef,useState, type FormEvent } from "react";
import { AdminDirectoryPanel } from "./AdminDirectoryPanel";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";
import type { AccountRole } from "@/lib/roles";
import { ShieldCheck, UserRoundSearch } from "lucide-react";

type AdminAudit={id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;changedFields:("name"|"role"|"extended-time-approved"|"extended-time-revoked")[]};
type AdminUser={
  id:string; email:string; name:string; createdAt:string;
  role:AccountRole;extendedPracticeTime?:boolean;
};
type PendingRoleReview={
  id:string;email:string;name:string;
  previousRole:AccountRole;nextRole:AccountRole;
};
export function AdminUsersPanel({accountId,onOpenApprovals}:{accountId:string|null;onOpenApprovals:()=>void}){
  const { t: ui } = useInterfaceLanguage();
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
  const lookupSequence=useRef(0);
  const [review,setReview]=useState<PendingRoleReview|null>(null);
  const [reviewConfirmation,setReviewConfirmation]=useState("");
  const apply=(value:AdminUser,history:AdminAudit[]=[])=>{
    setUser(value);setName(value.name);setRole(value.role);setAudit(history);
  };
  async function loadAccount(targetEmail:string) {
    // A slow prior lookup cannot overwrite a newer selected account.
    const lookupId=++lookupSequence.current;
    setBusy(true);setUser(null);setReview(null);setReviewConfirmation("");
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
    setDirectoryRevision(r=>r+1);
  }
  async function commitChanges(change:PendingRoleReview){
    if(!user||busy||user.id!==change.id)return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>(
        "/api/admin/users","POST",{
          email:change.email,name:change.name,
          ...(change.nextRole!==change.previousRole?{role:change.nextRole}:{}),
        });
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
      setReview(change);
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
  const protectedAdmin=Boolean(user?.role==="admin"&&!canManageAdmins);
  return <div className="role-dashboard">
    <details className="card">
      <summary>{ui("Registration invitation")}</summary>
      <p>{ui("Generate a private, single-use link valid for 48 hours. No email is sent. Instructor access still requires approval.")}</p>
      <form className="field" onSubmit={issue} onChange={()=>setInvite("")}>
        <label>{ui("Invited email")}<input name="email" type="email" required disabled={issuing} maxLength={180}/></label>
        <label>{ui("Invitation role")}<select name="role" disabled={issuing}>
          <option value="student">{ui("Student")}</option><option value="parent">{ui("Parent")}</option>
          <option value="center">{ui("Learning center")}</option><option value="instructor">{ui("Instructor applicant")}</option>
        </select></label>
        <button type="submit" className="btn secondary" disabled={issuing}>{ui("Generate link")}</button>
        {inviteError && <Alert>{inviteError}</Alert>}
        {invite && <label>{ui("Private invitation link")}<input readOnly value={invite} onFocus={e=>e.target.select()}/></label>}
      </form>
    </details>
    <AdminDirectoryPanel revision={directoryRevision} onSelect={loadAccount}/>
    <section className="card" aria-label={ui("Admin account management")}>
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> {ui("Manage accounts and staff roles")}</h3>
        <p className="muted">{ui("Find an account to edit its name or review a role change.")}</p>
      </div>
      <button type="button" className="btn secondary small" onClick={onOpenApprovals}>{ui("Review staff requests")}</button>
    </div>
    <form onSubmit={find} className="field" style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end"}}>
      <div style={{flex:"1 1 240px"}}>
        <label htmlFor="admin-email">{ui("Registered email")}</label>
        <input id="admin-email" type="email" required maxLength={180} value={email}
          onChange={event=>setEmail(event.target.value)} placeholder="student@example.com"/>
      </div>
      <button type="submit" className="btn secondary" disabled={busy}>
        <UserRoundSearch size={17}/> {busy?ui("Checking…"):ui("Find user")}
      </button>
    </form>
    {error&&<Alert>{error}</Alert>}
    {notice&&<p role="status" className="notice">{notice}</p>}
    {user&&protectedAdmin&&<p className="notice" role="status">{ui("Only the primary administrator may modify another administrator account.")}</p>}
    {user&&accountId&&user.id!==accountId&&(user.role==="instructor"||user.role==="student")&&<InternalInvitation key={user.id} accountId={accountId} target={user.id} primary={canManageAdmins}/>}
    {user&&<form onSubmit={save} style={{display:"grid",gap:14,marginTop:20}}>
      <div className="range-visual" style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
        <div><strong>{user.email}</strong>
          <p className="muted">{ui("Account created")} {new Date(user.createdAt).toLocaleDateString()}</p>
        </div>
        <span className="tag">{user.role.toUpperCase()}</span>
      </div>
      <div className="grid two-col">
        <div className="field">
          <label htmlFor="admin-user-name">{ui("Display name")}</label>
          <input id="admin-user-name" minLength={2} maxLength={60} disabled={protectedAdmin||busy||Boolean(review)} required
            value={name} onChange={event=>setName(event.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="admin-user-role">{ui("Account role")}</label>
          <select id="admin-user-role" value={role} disabled={protectedAdmin||busy||Boolean(review)}
            onChange={event=>setRole(event.target.value as AccountRole)}>
            {user.role==="parent" && <option value="parent">{ui("Parent")}</option>}
            {user.role==="center" && <option value="center">{ui("Learning center")}</option>}
            <option value="student">{ui("Student")}</option>
            <option value="instructor">{ui("Instructor — approved staff")}</option>
            {(canManageAdmins||user.role==="admin") && <option value="admin">{ui("Administrator — primary approval only")}</option>}
          </select>
        </div>
      </div>
      <p className="muted" style={{fontSize:12}}>
        {ui("Account lookup does not reveal passwords or private study records. This edits profile and staff permissions—not exam attempts or saved grades.")}
      </p>
      <button type="submit" className="btn primary"
        disabled={busy||protectedAdmin||Boolean(review)||(name===user.name&&role===user.role)}>
        <ShieldCheck size={16}/>
        {busy?ui("Saving…"):role!==user.role?ui("Review role change"):ui("Save user changes")}
      </button>
    </form>}
    {user?.role==="student"&&!review&&<button type="button" className="btn secondary" disabled={busy||!accountId} onClick={()=>void changeTiming()}>
      {user.extendedPracticeTime?ui("Revoke"):ui("Approve")} {ui("50% extra practice time")}
    </button>}
    {user&&review&&<section className="card admin-role-review"
      role="region" aria-label={ui("Review account role change")}>
      <h3>{ui("Review permission change")}</h3>
      <p className="muted">{ui("Confirm this account's new permissions before updating the server.")}</p>
      <dl className="admin-role-review__details">
        <div><dt>{ui("Account")}</dt><dd>{review.email}</dd></div>
        <div><dt>{ui("Current role")}</dt><dd>{review.previousRole}</dd></div>
        <div><dt>{ui("New role")}</dt><dd>{review.nextRole}</dd></div>
      </dl>
      <p className="notice" role="note">
        {review.nextRole==="admin"
          ?ui("Administrator access is powerful. Only the primary administrator can approve it.")
          :review.previousRole==="admin"
          ?ui("Removing administrator access takes effect for the account's existing sessions.")
          :ui("Instructor access permits creating classrooms, publishing assignments and grading enrolled students.")}
      </p>
      {requiredReviewWord&&<div className="field">
        <label htmlFor="admin-review-confirm">
          {ui("Type")} {requiredReviewWord} {ui("to confirm this change")}
        </label>
        <input id="admin-review-confirm" value={reviewConfirmation}
          autoComplete="off" maxLength={12} disabled={busy}
          onChange={e=>setReviewConfirmation(e.target.value)}
          placeholder={requiredReviewWord}/>
      </div>}
      <div className="admin-role-review__actions">
        <button type="button" className="btn ghost" disabled={busy}
          onClick={()=>{
            setReview(null);setReviewConfirmation("");
            setRole(user.role);setName(user.name);
          }}>{ui("Cancel review")}</button>
        <button type="button" className="btn primary" disabled={busy||
          Boolean(requiredReviewWord&&reviewConfirmation!==requiredReviewWord)}
          onClick={()=>void commitChanges(review)}>
          <ShieldCheck size={16}/> {busy?ui("Saving…"):ui("Confirm role change")}
        </button>
      </div>
    </section>}
    {user&&<section aria-label={ui("Account activity")} style={{marginTop:16}}>
      <h3>{ui("Recent account changes")}</h3>
      {audit.length?<div className="role-list" style={{marginTop:12}}>
        {audit.slice(0,10).map(entry=><div className="role-list-item" key={entry.id}>
          <div>
            <strong>{entry.changedFields.includes("extended-time-approved")?ui("Extra time approved"):entry.changedFields.includes("extended-time-revoked")?ui("Extra time revoked"):entry.changedFields.includes("role") ?
              `Role: ${entry.beforeRole} → ${entry.afterRole}` : ui("Display name updated")}</strong>
            <p><time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
              {" · "}{ui("Admin")} {entry.actorId.slice(0,8)}…</p>
          </div>
        </div>)}
      </div>:<p className="muted" style={{marginTop:12}}>{ui("No recorded administrative changes for this account.")}</p>}
    </section>}
  </section>
  </div>;
}
