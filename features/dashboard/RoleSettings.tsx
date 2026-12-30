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
    <div className="dash-grid role-settings-grid">
      <DashboardPanel title="Account profile">
        <form onSubmit={onSaveProfile}>
          <label className="field" htmlFor="account-profile-name"><span>Your display name</span>
            <input id="account-profile-name" value={profileName} onChange={event=>onProfileName(event.target.value)}
              minLength={2} maxLength={60} required autoComplete="name" disabled={profileBusy}/>
          </label>
          <p className="hint">Earlier records may still show your previous name.</p>
          {profileError&&<p className="notice" role="alert">{profileError}</p>}
          {profileConflict&&<p className="muted">Load the current name, review your changes, then save again.</p>}
          <div className="role-settings-actions">
            <button type="submit" className="btn primary" disabled={profileBusy||profileConflict}><Save size={16}/>{profileBusy?"Saving profile…":"Save account name"}</button>
            <button type="button" className="btn ghost" disabled={profileBusy} onClick={()=>void onRefreshProfile()}>Load current name</button>
          </div>
        </form>
      </DashboardPanel>
      <DashboardPanel title="Signed in as">
        <strong>{accountName || "Your account"}</strong>
        <p className="muted">{label}</p>
        <p className="hint">Sign out when you finish on a shared device.</p>
        <button type="button" className="btn secondary" disabled={profileBusy} onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> Sign out</button>
      </DashboardPanel>
    </div>
    {(accountRole==="center"||accountRole==="instructor")&&accountId&&<BranchPreferences key={"branch:" + accountId} accountId={accountId} delegated={accountRole==="instructor"}/> }
    {accountRole==="instructor"&&accountId&&<RequestAccessPanel key={"access:" + accountId} accountId={accountId}/>}
    {(accountRole === "instructor" || accountRole === "center") && accountId && <MyPlanPanel key={"plan:" + accountId} accountId={accountId} />}
  </div>;
}
