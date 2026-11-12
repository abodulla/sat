"use client";
import { useState, type FormEvent } from "react";
import { Alert } from "@/components/atoms/Alert";
import { request } from "@/lib/client/api";
import type { AccountRole, ExamTrack } from "@/lib/roles";
import { ShieldCheck, UserRoundSearch } from "lucide-react";

type AdminUser={
  id:string; email:string; name:string; createdAt:string;
  role:AccountRole; preferredExam:ExamTrack|null;
};
export function AdminUsersPanel(){
  const [email,setEmail]=useState("");
  const [user,setUser]=useState<AdminUser|null>(null);
  const [name,setName]=useState("");
  const [role,setRole]=useState<AccountRole>("student");
  const [track,setTrack]=useState<ExamTrack>("sat");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const apply=(value:AdminUser)=>{
    setUser(value);setName(value.name);setRole(value.role);
    setTrack(value.preferredExam??"sat");
  };
  async function find(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setUser(null);setError("");setNotice("");
    try{
      const result=await request<{user:AdminUser}>(
        "/api/admin/users?email="+encodeURIComponent(email.trim()));
      apply(result.user);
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
      const result=await request<{user:AdminUser}>("/api/admin/users","POST",{
        email:user.email,name,role,preferredExam:track,
      });
      apply(result.user);setNotice("Account profile and permissions saved.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="card" aria-label="Admin account management">
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> Manage accounts and staff roles</h3>
        <p className="muted">Only admins can approve instructors and other admins. Search a registered user by exact email.</p>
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
          <input id="admin-user-name" minLength={2} maxLength={60} required
            value={name} onChange={event=>setName(event.target.value)}/>
        </div>
        <div className="field">
          <label htmlFor="admin-user-role">Account role</label>
          <select id="admin-user-role" value={role}
            onChange={event=>setRole(event.target.value as AccountRole)}>
            <option value="student">Student</option>
            <option value="instructor">Instructor — approved staff</option>
            <option value="admin">Administrator — full access</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-user-track">Primary student exam</label>
          <select id="admin-user-track" value={track}
            onChange={event=>setTrack(event.target.value as ExamTrack)}>
            <option value="sat">Digital SAT</option>
            <option value="est-i">EST I</option>
            <option value="act">Enhanced ACT</option>
          </select>
        </div>
      </div>
      <p className="muted" style={{fontSize:12}}>
        Account lookup does not reveal passwords or private study records.
        This edits the registered profile, preferred exam and permissions—not exam answers.
      </p>
      <button type="submit" className="btn primary" disabled={busy}>
        <ShieldCheck size={16}/> {busy?"Saving…":"Save user changes"}
      </button>
    </form>}
  </section>;
}
