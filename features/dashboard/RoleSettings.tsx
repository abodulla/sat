"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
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
  const { t: ui } = useInterfaceLanguage();
  const admin=accountRole==="admin";
  const label=admin?"Administrator":accountRole==="instructor"?"Instructor":
    accountRole==="parent"?"Parent":"Learning center";
  return <div className={`dash-page dash-page--${accountRole}`}>
    <header className="role-operation-header"><div>
      <h2>{ui("Your workspace settings")}</h2>
      <p>{accountName || "Your account"} · {label}</p>
    </div></header>
    <div className="dash-grid">
      <DashboardPanel title={ui("Account identity")}>
        <form onSubmit={onSaveProfile} style={{marginTop:20}}>
          <label className="field" htmlFor="account-profile-name"><span>{ui("Your display name")}</span>
            <input id="account-profile-name" value={profileName} onChange={event=>onProfileName(event.target.value)}
              minLength={2} maxLength={60} required autoComplete="name" disabled={profileBusy}/>
          </label>
          <p className="hint">{ui("This name appears on your account and newly created classroom or connection records. Earlier records may retain the name used when they were created.")}</p>
          {profileError&&<p className="notice" role="alert">{profileError}</p>}
          {profileConflict&&<p className="muted">{ui("Load the current name, review your changes, then save again.")}</p>}
          <div className="academy-row" style={{gap:10,flexWrap:"wrap",marginTop:16}}>
            <button type="submit" className="btn primary" disabled={profileBusy||profileConflict}><Save size={16}/>{profileBusy?ui("Saving profile…"):ui("Save account name")}</button>
            <button type="button" className="btn ghost" disabled={profileBusy} onClick={()=>void onRefreshProfile()}>{ui("Load current name")}</button>
          </div>
        </form>
      </DashboardPanel>
      <DashboardPanel title={ui("Security & session")} detail="Protect this account when using shared computers">
        <p className="muted">{ui("Sign out to end this session. Your account and saved work will stay available.")}</p>
        <button type="button" className="btn secondary" disabled={profileBusy} onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> {ui("Sign out")}</button>
      </DashboardPanel>
    </div>
    {accountRole==="instructor"&&<RequestAccessPanel/>}
    {(accountRole === "instructor" || accountRole === "center") && accountId && <MyPlanPanel key={accountId} accountId={accountId} />}
  </div>;
}
