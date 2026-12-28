"use client";
import { useState } from "react";
import { DailyBriefing } from "@/features/admin/Briefing";
import {accessEventLabel} from "@/lib/domain/admin-activity";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import {ArrowRight,Activity,Database,KeyRound,RefreshCcw,ShieldCheck,Users} from "lucide-react";
import {DashboardHeader} from "./components/DashboardHeader";
import {DashboardStat} from "./components/DashboardStat";
import {DashboardPanel} from "./components/DashboardPanel";
import {DashboardWorkflow} from "./components/DashboardWorkflow";
import {useDashboardResource,dashboardJson} from "./hooks/useDashboardResource";
import type {Page} from "@/features/studio/model";

type AdminOverviewData={
  canManageAdmins:boolean;
  services:{accountsConfigured:boolean;storageConnected:boolean;storageProvider:string;aiAgentConfigured:boolean};
  note:string;
};
type RecentAccount={id:string;name:string;email:string;role:string};
type AccountDirectory={users:RecentAccount[];totalIndexed:number;note:string};
type PendingRequest={id:string;email:string;name:string;currentRole:string;requestedRole:"instructor"|"admin";requestedAt:string};
type ApprovalsInbox={requests:PendingRequest[];hasMore:boolean};
type AdminActivityEvent={id:string;at:string;targetName:string;actorRef:string;
  beforeRole:string;afterRole:string;changedFields:string[]};
type ActivitySnapshot={events:AdminActivityEvent[];scannedChangeCount:number;
  accountsInspected:number;hasMore:boolean;note:string};
type AdminData={overview:AdminOverviewData;directory:AccountDirectory|null;directoryError:string;
  approvals:ApprovalsInbox|null;approvalsError:string;
  activity:ActivitySnapshot|null;activityError:string;};
async function loadAdminData(signal:AbortSignal):Promise<AdminData>{
  const overview=await dashboardJson<AdminOverviewData>("/api/admin/overview",signal);
  let directory:AccountDirectory|null=null,directoryError="";
  try{directory=await dashboardJson<AccountDirectory>("/api/admin/directory?page=0",signal);}
  catch(error){if(!signal.aborted)directoryError=error instanceof Error?error.message:"Account directory unavailable.";}
  let approvals:ApprovalsInbox|null=null,approvalsError="";
  try{approvals=await dashboardJson<ApprovalsInbox>("/api/admin/access-requests",signal);}
  catch(error){if(!signal.aborted)approvalsError=error instanceof Error?error.message:"Approvals unavailable.";}
  let activity:ActivitySnapshot|null=null,activityError="";
  try{activity=await dashboardJson<ActivitySnapshot>("/api/admin/activity",signal);}
  catch(error){if(!signal.aborted)activityError=error instanceof Error?error.message:"Activity unavailable.";}
  return {overview,directory,directoryError,approvals,approvalsError,activity,activityError};
}
const storageStatus=(flag:boolean|undefined)=>flag===undefined?"—":flag?"Connected":"Unavailable";
const configStatus=(flag:boolean|undefined)=>flag===undefined?"—":flag?"Configured":"Not configured";
export function AdminDashboard({navigate,accountId,ai}:{accountId?:string|null;ai?:boolean;navigate:(page:Page)=>void}){
  const {data,error,loading,refresh}=useDashboardResource(loadAdminData);
  const [version,reload]=useState(0);
  const services=data?.overview.services;
  const directory=data?.directory;
  const adminAccess=data?.overview.canManageAdmins;
  const approvals=data?.approvals;
  const awaitingReview=Boolean(approvals?.requests.length);
  const activity=data?.activity;
  return <div className="dash-page dash-page--admin">
    <DashboardHeader tone="admin" eyebrow="ADMIN / SAT STUDIO"
      title="Platform control center"
      description="Review access requests, manage accounts and check service status."
      actions={<>
        {awaitingReview && <button type="button" className="btn primary" onClick={()=>navigate("admin-approvals")}>
          <ShieldCheck size={17}/> Review staff requests
        </button>}
        <button type="button" className={awaitingReview?"btn ghost":"btn primary"} onClick={()=>navigate("admin-users")}><Users size={17}/> Manage accounts <ArrowRight size={16}/></button>
        <button type="button" className="btn ghost" disabled={loading} onClick={()=>{refresh();reload(n=>n+1)}}><RefreshCcw size={16}/> Refresh</button>
      </>}
      aside={<div className="dash-feature-kpi"><span>ADMIN ACCESS</span>
        <strong><ShieldCheck size={32}/></strong>
        <p>{data?(adminAccess?"Primary administrator":"Authorized administrator"):loading?"Verifying permissions…":"Permissions could not be loaded"}</p>
        {data && <small>{adminAccess?"You can authorize other administrators":"Only the primary administrator can grant admin access"}</small>}
      </div>}/>
    {accountId&&<DailyBriefing key={accountId+String(version)} accountId={accountId} ai={!!ai} navigate={navigate}/>}
    {loading && <StudioLoading>{data ? "Refreshing administration overview…" : "Loading administration overview…"}</StudioLoading>}
    {error && <StudioError
      title={data ? "Administration overview couldn’t refresh" : "Administration overview unavailable"}
      message={data ? `${error} Showing the last loaded information.` : error}
      onRetry={refresh}
      busy={loading}
    />}
    {data && <>
    <div className="dash-stats">
      <DashboardStat tone="violet" icon={<Users size={20}/>} label="Indexed accounts" value={directory?directory.totalIndexed:"—"} detail="Accounts in the directory"/>
      <DashboardStat tone="lime" icon={<Database size={20}/>} label="Account storage" value={storageStatus(services?.storageConnected)} detail={services?.storageProvider === "local-file-dev" ? "Local development" : services?.storageProvider ?? "Checking connection"}/>
      <DashboardStat tone="blue" icon={<KeyRound size={20}/>} label="Sign-in service" value={configStatus(services?.accountsConfigured)} detail="Account configuration"/>
      <DashboardStat tone="amber" icon={<Activity size={20}/>} label="Staff approvals" value={approvals?approvals.requests.length:"—"}
        detail={approvals?.hasMore?"First page of Staff Approvals":"Requests you may review"}/>
    </div>
    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title="Registered accounts" detail="Recently indexed accounts"
        action={<button className="btn ghost small" type="button" onClick={()=>navigate("admin-users")}>Open manager <ArrowRight size={15}/></button>}>
        {!directory?<StudioError title="Account directory unavailable"
          message={data.directoryError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
          directory.users.length===0?<p className="dash-empty">No accounts indexed yet. Existing accounts can be found by exact email.</p>:
          <div className="dash-list">{directory.users.slice(0,6).map(user=><div className="dash-list__row" key={user.id}>
            <div className="dash-list__avatar">{user.name.slice(0,1).toUpperCase()}</div>
            <div className="dash-list__main"><strong>{user.name}</strong><p>{user.email}</p></div>
            <span className="dash-tag">{user.role}</span>
          </div>)}</div>}
        <p className="dash-subtext">Older accounts may be missing from this list. Search by exact email in User Management.</p>
      </DashboardPanel>
      <DashboardPanel title="Administration workflow">
        <DashboardWorkflow steps={[
          {
            id:"requests",title:"Review staff access requests",
            description:adminAccess?"Instructor and administrator applications.":"Instructor applications only.",
            context:approvals?.hasMore?"More accounts to check in Staff Approvals":approvals?`${approvals.requests.length} pending`:"Approvals unavailable",
            attention:awaitingReview,
            actionLabel:"Review requests",onAction:()=>navigate("admin-approvals"),
          },
          {
            id:"accounts",title:"Manage account permissions",
            description:"Find an account by email and review its role.",
            context:adminAccess?"Primary admin privileges available":"Administrator grants require primary approval",
            actionLabel:"Manage accounts",onAction:()=>navigate("admin-users"),
          },
          {
            id:"services",title:"Check integrations",
            description:"Review account storage, email and AI configuration.",
            context:`AI service · ${configStatus(services?.aiAgentConfigured)}`,
            actionLabel:"Open integrations",onAction:()=>navigate("admin-integrations"),
          },
          {
            id:"audit",title:"Inspect permission activity",
            description:"Check recent role, access and profile changes.",
            context:activity?`${activity.events.length} recent event${activity.events.length===1?"":"s"} in the indexed sample`:"Recent activity not available",
            actionLabel:"View activity",onAction:()=>{
              const activityPanel=document.getElementById("admin-permission-activity");
              activityPanel?.focus({preventScroll:true});
              activityPanel?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
            },
          },
          {
            id:"preferences",title:"Adjust workspace appearance",
            description:"Choose your theme, text size and motion preferences.",
            actionLabel:"Open settings",onAction:()=>navigate("settings"),
          },
        ]}/>
      </DashboardPanel>
    </div>
    <DashboardPanel title="Staff access requests" detail={adminAccess?"Instructor and administrator requests":"Instructor requests"}
      action={<button type="button" className="btn ghost small"
        onClick={()=>navigate("admin-approvals")}>Open approvals <ArrowRight size={15}/></button>}>
      {!approvals?<StudioError title="Staff requests unavailable"
        message={data.approvalsError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
        approvals.requests.length?<div className="dash-list">
          {approvals.requests.slice(0,5).map(item=><div className="dash-list__row" key={item.id}>
            <div className="dash-list__avatar"><ShieldCheck size={19}/></div>
            <div className="dash-list__main"><strong>{item.name}</strong>
              <p>{item.email} · Requests {item.requestedRole}</p></div>
            <span className="dash-tag">{item.currentRole}</span>
          </div>)}
        </div>:<p className="dash-empty">{approvals.hasMore
          ? "No requests on this page. Open Staff Approvals to check the rest of the queue."
          : "No staff requests are waiting for your approval."}</p>}
      <p className="dash-subtext">Approval is never automatic. Only the primary administrator can approve new admins.</p>
    </DashboardPanel>
    <div id="admin-permission-activity" className="dash-scroll-anchor" tabIndex={-1} role="region" aria-label="Recent permission changes">
    <DashboardPanel title="Recent permission changes"
      detail="Changes to recently indexed accounts"
      action={<button type="button" className="btn ghost small" onClick={refresh} disabled={loading}>
        <RefreshCcw size={15}/> Refresh</button>}>
      {!activity?<StudioError title="Account activity unavailable"
        message={data.activityError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
       activity.events.length?<div className="dash-list">
        {activity.events.map(event=><div key={event.id} className="dash-list__row">
          <div className="dash-list__avatar"><ShieldCheck size={19}/></div>
          <div className="dash-list__main"><strong>{event.targetName}</strong>
            <p>{accessEventLabel(event.changedFields[0]) ? accessEventLabel(event.changedFields[0]) : event.changedFields.includes("extended-time-approved")?"Extra time approved":event.changedFields.includes("extended-time-revoked")?"Extra time revoked":event.changedFields.includes("role")
              ?`Access: ${event.beforeRole} → ${event.afterRole}`:"Display name updated"}</p>
            <p><time dateTime={event.at}>{new Date(event.at).toLocaleString("en-US")}</time>
              {" · "}Admin {event.actorRef}…</p>
          </div>
        </div>)}
       </div>:<p className="dash-empty">No recent permission changes among indexed accounts.</p>}
      <p className="dash-subtext">This view is limited to recently indexed accounts and is not a complete security log.
        {activity?.hasMore?" " + "Older indexed accounts may contain additional changes.":""}</p>
    </DashboardPanel>
    </div>
    </>}
  </div>;
}
