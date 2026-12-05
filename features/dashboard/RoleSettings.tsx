"use client";
import {LogOut,ShieldCheck,GraduationCap,UserRoundCog,Save} from "lucide-react";
import type {FormEvent} from "react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardPanel} from "./components/DashboardPanel";
import type {AccountRole} from "@/lib/roles";
import {RequestAccessPanel} from "@/features/access/RequestAccessPanel";
export function RoleSettings({accountRole,accountName,onLogout,profileName,onProfileName,onSaveProfile,profileBusy,profileError,profileConflict,onRefreshProfile}:{
  accountRole:Extract<AccountRole,"admin"|"instructor"|"parent"|"center">;
  accountName:string;onLogout:()=>Promise<void>;
  profileName:string;onProfileName:(name:string)=>void;
  onSaveProfile:(event:FormEvent<HTMLFormElement>)=>Promise<void>;
  profileBusy:boolean;profileError:string|null;profileConflict:boolean;
  onRefreshProfile:()=>Promise<void>;
}){
  const admin=accountRole==="admin";
  const label=admin?"Administrator":accountRole==="instructor"?"Instructor":
    accountRole==="parent"?"Parent":"Learning center";
  return <div className={`dash-page dash-page--${accountRole}`}>
    <DashboardHeader tone={admin?"admin":"instructor"}
      eyebrow={accountRole.toUpperCase()+" / ACCOUNT"}
      title="Your workspace settings"
      description="Your workspace is private. Parent access requires student approval; learning-center access requires instructor approval."
      aside={<div className="dash-feature-kpi">
        <span>ACCOUNT TYPE</span>
        <strong>{admin?<ShieldCheck size={36}/>:<GraduationCap size={36}/>}</strong>
        <p>{label}</p>
        <small>{accountName||"Your verified account"}</small>
      </div>}/>
    {accountRole==="instructor"&&<RequestAccessPanel/>}
    <div className="dash-grid">
      <DashboardPanel title="Account identity" detail="Permissions are verified on every authenticated request">
        <div className="dash-list">
          <div className="dash-list__row">
            <div className="dash-list__avatar"><UserRoundCog size={20}/></div>
            <div className="dash-list__main"><strong>{accountName||"Verified account"}</strong><p>{label} account</p></div>
            <span className="dash-tag">{accountRole}</span>
          </div>
        </div>
        <form onSubmit={onSaveProfile} style={{marginTop:20}}>
          <label className="field" htmlFor="account-profile-name"><span>Your display name</span>
            <input id="account-profile-name" value={profileName} onChange={event=>onProfileName(event.target.value)}
              minLength={2} maxLength={60} required autoComplete="name" disabled={profileBusy}/>
          </label>
          <p className="hint">This name appears on your account and newly created classroom or connection records. Earlier records may retain the name used when they were created.</p>
          {profileError&&<p className="notice" role="alert">{profileError}</p>}
          {profileConflict&&<p className="muted">Load the current name, review your changes, then save again.</p>}
          <div className="academy-row" style={{gap:10,flexWrap:"wrap",marginTop:16}}>
            <button type="submit" className="btn primary" disabled={profileBusy||profileConflict}><Save size={16}/>{profileBusy?"Saving profile…":"Save account name"}</button>
            <button type="button" className="btn ghost" disabled={profileBusy} onClick={()=>void onRefreshProfile()}>Load current name</button>
          </div>
        </form>
        <p className="dash-subtext">The server enforces separate permissions for each role. Parents need student approval, and learning centers need instructor approval, before they can view permitted summaries.</p>
      </DashboardPanel>
      <DashboardPanel title="Security & session" detail="Protect this account when using shared computers">
        <p className="muted">Your dashboard is private to your authenticated account. Logging out ends the current session; it does not delete your data.</p>
        <button type="button" className="btn secondary" disabled={profileBusy} onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> Sign out</button>
      </DashboardPanel>
    </div>
  </div>;
}
