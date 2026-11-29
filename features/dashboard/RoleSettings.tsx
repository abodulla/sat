"use client";
import {LogOut,ShieldCheck,GraduationCap,UserRoundCog} from "lucide-react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardPanel} from "./components/DashboardPanel";
import type {AccountRole} from "@/lib/roles";
import {RequestAccessPanel} from "@/features/access/RequestAccessPanel";
export function RoleSettings({accountRole,accountName,onLogout}:{
  accountRole:Extract<AccountRole,"admin"|"instructor"|"parent"|"center">;
  accountName:string;onLogout:()=>Promise<void>;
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
        <p className="dash-subtext">The server enforces separate permissions for each role. Parents need student approval, and learning centers need instructor approval, before they can view permitted summaries.</p>
      </DashboardPanel>
      <DashboardPanel title="Security & session" detail="Protect this account when using shared computers">
        <p className="muted">Your dashboard is private to your authenticated account. Logging out ends the current session; it does not delete your data.</p>
        <button type="button" className="btn secondary" onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> Sign out</button>
      </DashboardPanel>
    </div>
  </div>;
}
