"use client";
import { BranchPreferences } from "@/features/center/BranchPreferences";
import {LogOut,Save} from "lucide-react";
import type {FormEvent} from "react";
import {DashboardPanel} from "./components/DashboardPanel";
import type {AccountRole} from "@/lib/roles";
import { MyPlanPanel } from "@/features/billing/MyPlanPanel";
import {RequestAccessPanel} from "@/features/access/RequestAccessPanel";
export function RoleSettings({accountRole,accountId,accountName,onLogout,profileName,onProfileName,onSaveProfile,profileBusy,profileError,profileConflict,onRefreshProfile}:{
  accountRole:Extract<AccountRole,"admin"|"instructor"|"parent"|"center">;
  accountId: string | null;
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
    <header className="role-operation-header"><div>
      <h2>Your workspace settings</h2>
      <p>{accountName || "Your account"} · {label}</p>
    </div></header>
    <div className="dash-grid">
      <DashboardPanel title="Account identity">
        <form onSubmit={onSaveProfile} style={{marginTop:20}}>
          <label className="field" htmlFor="account-profile-name"><span>Your display name</span>
            <input id="account-profile-name" value={profileName} onChange={event=>onProfileName(event.target.value)}
              minLength={2} maxLength={60} required autoComplete="name" disabled={profileBusy}/>
          </label>
          <p className="hint">New classroom and connection records use this name. Earlier records may keep the previous name.</p>
          {profileError&&<p className="notice" role="alert">{profileError}</p>}
          {profileConflict&&<p className="muted">Load the current name, review your changes, then save again.</p>}
          <div className="academy-row" style={{gap:10,flexWrap:"wrap",marginTop:16}}>
            <button type="submit" className="btn primary" disabled={profileBusy||profileConflict}><Save size={16}/>{profileBusy?"Saving profile…":"Save account name"}</button>
            <button type="button" className="btn ghost" disabled={profileBusy} onClick={()=>void onRefreshProfile()}>Load current name</button>
          </div>
        </form>
      </DashboardPanel>
      <DashboardPanel title="Security & session">
        <p className="muted">Sign out when you finish on a shared computer. Your saved work stays in your account.</p>
        <button type="button" className="btn secondary" disabled={profileBusy} onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> Sign out</button>
      </DashboardPanel>
    </div>
    {(accountRole==="center"||accountRole==="instructor")&&accountId&&<BranchPreferences key={accountId} accountId={accountId} delegated={accountRole==="instructor"}/> }
    {accountRole==="instructor"&&accountId&&<RequestAccessPanel key={accountId} accountId={accountId}/>}
    {(accountRole === "instructor" || accountRole === "center") && accountId && <MyPlanPanel key={accountId} accountId={accountId} />}
  </div>;
}
