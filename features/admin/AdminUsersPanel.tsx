"use client";
import { useState, type FormEvent } from "react";
import { AdminDirectoryPanel } from "./AdminDirectoryPanel";
import {AdminStaffRequestsPanel} from "./AdminStaffRequestsPanel";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";
import type { AccountRole } from "@/lib/roles";
import { ShieldCheck, UserRoundSearch } from "lucide-react";

type AdminAudit={id:string;at:string;actorId:string;beforeRole:AccountRole;afterRole:AccountRole;changedFields:("name"|"role")[]};
type AdminUser={
  id:string; email:string; name:string; createdAt:string;
  role:AccountRole;
};
export function AdminUsersPanel(){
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
  const apply=(value:AdminUser,history:AdminAudit[]=[])=>{
    setUser(value);setName(value.name);setRole(value.role);setAudit(history);
  };
  async function loadAccount(targetEmail:string) {
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>(
        "/api/admin/users?email="+encodeURIComponent(targetEmail));
      setEmail(result.user.email);apply(result.user,result.audit);setCanManageAdmins(result.canManageAdmins);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function find(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setUser(null);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>(
        "/api/admin/users?email="+encodeURIComponent(email.trim()));
      apply(result.user,result.audit);setCanManageAdmins(result.canManageAdmins);
      setDirectoryRevision(r=>r+1);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!user||busy)return;
    if(role==="admin"&&user.role!=="admin" &&
       !confirm("Grant full administrator authority to this account? Only authorized admins can reverse this."))
      return;
    if(role!==user.role && !confirm("Change this account from "+user.role+" to "+role+"?"))return;
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser;audit:AdminAudit[];canManageAdmins:boolean}>("/api/admin/users","POST",{
        email:user.email,name,...(role!==user.role?{role}:{}),
      });
      apply(result.user,result.audit);setCanManageAdmins(result.canManageAdmins);
      setDirectoryRevision(r=>r+1);
      setNotice("Account profile and permissions saved.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  const protectedAdmin=Boolean(user?.role==="admin"&&!canManageAdmins);
  return <div className="role-dashboard">
    <AdminStaffRequestsPanel revision={directoryRevision} onChanged={()=>setDirectoryRevision(r=>r+1)}/>
    <AdminDirectoryPanel revision={directoryRevision} onSelect={loadAccount}/>
    <section className="card" aria-label="Admin account management">
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> Manage accounts and staff roles</h3>
        <p className="muted">Administrators manage students and instructors; only the primary administrator can approve new admins.</p>
      </div>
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
    {user&&<form onSubmit={save} style={{display:"grid",gap:14,marginTop:20}}>
      <div className="range-visual" style={{display:"flex",justifyContent:"space-between",gap:12,flexWrap:"wrap"}}>
        <div><strong>{user.email}</strong>
          <p className="muted">Account created {new Date(user.createdAt).toLocaleDateString()}</p>
        </div>
        <span className="tag">{user.role.toUpperCase()}</span>
      </div>
      <div className="grid two-col">
        <div className="field">
          <label htmlFor="admin-user-name">Display name</label>
          <input id="admin-user-name" minLength={2} maxLength={60} disabled={protectedAdmin} required
            value={name} onChange={event=>setName(event.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="admin-user-role">Account role</label>
          <select id="admin-user-role" value={role} disabled={protectedAdmin}
            onChange={event=>setRole(event.target.value as AccountRole)}>
            <option value="student">Student</option>
            <option value="instructor">Instructor — approved staff</option>
            {(canManageAdmins||user.role==="admin") && <option value="admin">Administrator — primary approval only</option>}
          </select>
        </div>
      </div>
      <p className="muted" style={{fontSize:12}}>
        Account lookup does not reveal passwords or private study records.
        This edits profile and staff permissions—not exam attempts or saved grades.
      </p>
      <button type="submit" className="btn primary" disabled={busy||protectedAdmin}>
        <ShieldCheck size={16}/> {busy?"Saving…":"Save user changes"}
      </button>
    </form>}
    {user&&<section aria-label="Account activity" style={{marginTop:16}}>
      <h3>Recent account changes</h3>
      {audit.length?<div className="role-list" style={{marginTop:12}}>
        {audit.slice(0,10).map(entry=><div className="role-list-item" key={entry.id}>
          <div>
            <strong>{entry.changedFields.includes("role") ?
              `Role: ${entry.beforeRole} → ${entry.afterRole}` : "Display name updated"}</strong>
            <p><time dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
              {" · "}Admin {entry.actorId.slice(0,8)}…</p>
          </div>
        </div>)}
      </div>:<p className="muted" style={{marginTop:12}}>No recorded administrative changes for this account.</p>}
    </section>}
  </section>
  </div>;
}
