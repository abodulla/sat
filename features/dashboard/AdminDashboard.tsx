"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import {ArrowRight,Activity,Database,KeyRound,RefreshCcw,ShieldCheck,UserRoundCog,Users} from "lucide-react";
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
export function AdminDashboard({navigate}:{navigate:(page:Page)=>void}){
  const { t: ui } = useInterfaceLanguage();
  const {data,error,loading,refresh}=useDashboardResource(loadAdminData);
  const services=data?.overview.services;
  const directory=data?.directory;
  const adminAccess=data?.overview.canManageAdmins;
  const approvals=data?.approvals;
  const activity=data?.activity;
  return <div className="dash-page dash-page--admin">
    <DashboardHeader tone="admin" eyebrow="ADMIN / SAT STUDIO"
      title={ui("Platform control center")}
      description="Review access requests, manage accounts and check service status."
      actions={<>
        <button type="button" className="btn primary" onClick={()=>navigate("admin-users")}><Users size={17}/> {ui("Manage accounts")} <ArrowRight size={16}/></button>
        <button type="button" className="btn ghost" disabled={loading} onClick={refresh}><RefreshCcw size={16}/> {ui("Refresh")}</button>
      </>}
      aside={<div className="dash-feature-kpi"><span>{ui("ADMIN ACCESS")}</span>
        <strong><ShieldCheck size={32}/></strong>
        <p>{data?(adminAccess?"Primary administrator":"Authorized administrator"):loading?ui("Verifying permissions…"):ui("Permissions could not be loaded")}</p>
        {data && <small>{adminAccess?ui("You can authorize other administrators"):ui("New administrator approvals are restricted")}</small>}
      </div>}/>
    {loading && <StudioLoading>{data ? ui("Refreshing administration overview…") : ui("Loading administration overview…")}</StudioLoading>}
    {error && <StudioError
      title={data ? ui("Administration overview couldn’t refresh") : ui("Administration overview unavailable")}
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
        detail={approvals?.hasMore?"More requests available in Staff Approvals":"Requests you may review"}/>
    </div>
    <div className="dash-grid dash-grid--wide">
      <DashboardPanel title={ui("Registered accounts")} detail="Recently indexed accounts"
        action={<button className="btn ghost small" type="button" onClick={()=>navigate("admin-users")}>{ui("Open manager")} <ArrowRight size={15}/></button>}>
        {!directory?<StudioError title={ui("Account directory unavailable")}
          message={data.directoryError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
          directory.users.length===0?<p className="dash-empty">{ui("No accounts indexed yet. Existing accounts can be found by exact email.")}</p>:
          <div className="dash-list">{directory.users.slice(0,6).map(user=><div className="dash-list__row" key={user.id}>
            <div className="dash-list__avatar">{user.name.slice(0,1).toUpperCase()}</div>
            <div className="dash-list__main"><strong>{user.name}</strong><p>{user.email}</p></div>
            <span className="dash-tag">{user.role}</span>
          </div>)}</div>}
        <p className="dash-subtext">{ui("The indexed count is not guaranteed to include older accounts. Exact-email lookup is available in account management.")}</p>
      </DashboardPanel>
      <DashboardPanel title={ui("Administration workflow")} detail="Review access, manage users and verify permission changes">
        <DashboardWorkflow steps={[
          {
            id:"requests",title:"Review staff access requests",
            description:"Check instructor or administrator requests before granting any new privileges.",
            context:approvals?`${approvals.requests.length} visible request${approvals.requests.length===1?"":"s"}`:"Approvals unavailable",
            attention:Boolean(approvals?.requests.length),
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
            description:"Review recent account role changes without exposing student workspaces.",
            context:activity?`${activity.events.length} recent event${activity.events.length===1?"":"s"} in the indexed sample`:"Recent activity not available",
            actionLabel:"View activity",onAction:()=>document.getElementById("admin-permission-activity")?.scrollIntoView({behavior:"smooth",block:"start"}),
          },
        ]}/>
      </DashboardPanel>
    </div>
    <DashboardPanel title={ui("Staff access requests")} detail="Review requests for instructor and administrator access"
      action={<button type="button" className="btn ghost small"
        onClick={()=>navigate("admin-approvals")}>{ui("Open approvals")} <ArrowRight size={15}/></button>}>
      {!approvals?<StudioError title={ui("Staff requests unavailable")}
        message={data.approvalsError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
        approvals.requests.length?<div className="dash-list">
          {approvals.requests.slice(0,5).map(item=><div className="dash-list__row" key={item.id}>
            <div className="dash-list__avatar"><ShieldCheck size={19}/></div>
            <div className="dash-list__main"><strong>{item.name}</strong>
              <p>{item.email} {ui("· Requests")} {item.requestedRole}</p></div>
            <span className="dash-tag">{item.currentRole}</span>
          </div>)}
        </div>:<p className="dash-empty">{ui("No staff requests are waiting for your approval.")}</p>}
      <p className="dash-subtext">{ui("Approval is never automatic. Only the primary administrator can approve new admins.")}</p>
    </DashboardPanel>
    <div id="admin-permission-activity" className="dash-scroll-anchor">
    <DashboardPanel title={ui("Recent permission changes")}
      detail="Changes to recently indexed accounts"
      action={<button type="button" className="btn ghost small" onClick={refresh} disabled={loading}>
        <RefreshCcw size={15}/> {ui("Refresh")}</button>}>
      {!activity?<StudioError title={ui("Account activity unavailable")}
        message={data.activityError || "Try refreshing the overview."} onRetry={refresh} busy={loading} />:
       activity.events.length?<div className="dash-list">
        {activity.events.map(event=><div key={event.id} className="dash-list__row">
          <div className="dash-list__avatar"><ShieldCheck size={19}/></div>
          <div className="dash-list__main"><strong>{event.targetName}</strong>
            <p>{event.changedFields.includes("extended-time-approved")?ui("Extra time approved"):event.changedFields.includes("extended-time-revoked")?ui("Extra time revoked"):event.changedFields.includes("role")
              ?`Access: ${event.beforeRole} → ${event.afterRole}`:ui("Display name updated")}</p>
            <p><time dateTime={event.at}>{new Date(event.at).toLocaleString()}</time>
              {" · "}{ui("Admin")} {event.actorRef}…</p>
          </div>
        </div>)}
       </div>:<p className="dash-empty">{ui("No recent permission changes among indexed accounts.")}</p>}
      <p className="dash-subtext">{ui("This view is limited to recently indexed accounts and is not a complete security log.")}
        {activity?.hasMore?" " + ui("Older indexed accounts may contain additional changes."):""}</p>
    </DashboardPanel>
    </div>
    </>}
  </div>;
}
