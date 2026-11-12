"use client";
import {LogOut,ShieldCheck,GraduationCap,UserRoundCog} from "lucide-react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardPanel} from "./components/DashboardPanel";
import type {AccountRole} from "@/lib/roles";
import {RequestAccessPanel} from "@/features/access/RequestAccessPanel";
export function RoleSettings({accountRole,accountName,onLogout}:{
  accountRole:Extract<AccountRole,"admin"|"instructor">;
  accountName:string;onLogout:()=>Promise<void>;
}){
  const admin=accountRole==="admin";
  return <div className={`dash-page dash-page--${accountRole}`}>
    <DashboardHeader tone={admin?"admin":"instructor"}
      eyebrow={admin?"ADMIN / ACCOUNT":"INSTRUCTOR / ACCOUNT"}
      title="Your workspace settings"
      description="This profile is isolated from student SAT scores. Only server-approved permissions control what you can access."
      aside={<div className="dash-feature-kpi">
        <span>ACCOUNT TYPE</span>
        <strong>{admin?<ShieldCheck size={36}/>:<GraduationCap size={36}/>}</strong>
        <p>{admin?"Administrator":"Instructor"}</p>
        <small>{accountName||"Your verified account"}</small>
      </div>}/>
    {!admin&&<RequestAccessPanel/>}
    <div className="dash-grid">
      <DashboardPanel title="Account identity" detail="Permissions are verified on every authenticated request">
        <div className="dash-list">
          <div className="dash-list__row">
            <div className="dash-list__avatar"><UserRoundCog size={20}/></div>
            <div className="dash-list__main"><strong>{accountName||"Verified account"}</strong><p>{admin?"Platform administrator":"SAT instructor"}</p></div>
            <span className="dash-tag">{accountRole}</span>
          </div>
        </div>
        <p className="dash-subtext">For a role change, contact the primary administrator. Public signup only creates SAT student accounts.</p>
      </DashboardPanel>
      <DashboardPanel title="Security & session" detail="Protect this account when using shared computers">
        <p className="muted">Your dashboard is private to your authenticated account. Logging out ends the current session; it does not delete your data.</p>
        <button type="button" className="btn secondary" onClick={()=>void onLogout()} style={{marginTop:20}}><LogOut size={16}/> Sign out</button>
      </DashboardPanel>
    </div>
  </div>;
}
