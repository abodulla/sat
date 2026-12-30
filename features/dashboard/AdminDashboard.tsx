"use client";
import { useCallback } from "react";
import { ApiError } from "@/lib/client/api";
import { reviewQueues } from "@/lib/domain/admin-overview";
import type { Report } from "@/lib/domain/service-operations";
import { Overview } from "./components/Overview";
import { QueueCards, ServiceHealth, SignInTrend, type Health, type SignIns } from "./AdminOverviewPanels";
import styles from "./AdminOverview.module.css";
import { DailyBriefing, useBriefing } from "@/features/admin/Briefing";
import {accessEventLabel} from "@/lib/domain/admin-activity";
import { StudioError, StudioLoading } from "@/components/atoms/StudioStatus";
import {ArrowRight,RefreshCcw,ShieldCheck,Ticket,Users,TriangleAlert} from "lucide-react";
import {DashboardPanel} from "./components/DashboardPanel";
import {DashboardWorkflow} from "./components/DashboardWorkflow";
import {useDashboardResource,dashboardJson} from "./hooks/useDashboardResource";
import type {Page} from "@/features/studio/model";

type AdminOverviewData={
  canManageAdmins:boolean;
  services:Health;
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
async function loadAdminData(signal: AbortSignal, accountId: string) {
  const overview = await dashboardJson<AdminOverviewData>("/api/admin/overview", signal, accountId);
  async function optional<T>(path: string) {
    try {
      return { value: await dashboardJson<T>("/api/admin/" + path, signal, accountId), error: "" };
    } catch (error) {
      if (signal.aborted || (error instanceof ApiError && [401,403,409].includes(error.status))) throw error;
      return { value: null, error: error instanceof Error ? error.message : "Report unavailable." };
    }
  }
  const [directory, approvals, activity, analytics, operations, catalog] = await Promise.all([
    optional<AccountDirectory>("directory?page=0"),
    optional<ApprovalsInbox>("access-requests"),
    optional<ActivitySnapshot>("activity"),
    optional<SignIns>("analytics"),
    optional<Report>("operations"),
    optional<{pending: number}>("content-governance?view=review&summary=1"),
  ]);
  return { overview, directory: directory.value, directoryError: directory.error,
    approvals: approvals.value, approvalsError: approvals.error,
    activity: activity.value, activityError: activity.error,
    analytics: analytics.value, operations: operations.value, catalog: catalog.value };
}
const configStatus=(flag:boolean|undefined)=>flag===undefined?"—":flag?"Configured":"Not configured";
type Navigate = (page: Page) => void;
type AdminHomeProps = { accountId:string; navigate:Navigate; onOpenCases?:()=>void };
export function AdminDashboard({navigate,accountId,ai,onOpenCases}:{accountId?:string|null;ai?:boolean;navigate:Navigate;onOpenCases?:()=>void}) {
  if (!accountId) return <p role="alert">Sign in to open administration.</p>;
  return <AdminHome key={accountId} accountId={accountId} navigate={navigate} onOpenCases={ai ? onOpenCases : undefined}/>;
}
function AdminHome({accountId,navigate,onOpenCases}:AdminHomeProps) {
  const load = useCallback((signal: AbortSignal) => loadAdminData(signal, accountId), [accountId]);
  const {data:result,error,loading,refresh:reload}=useDashboardResource(load);
  const data = error ? null : result;
  const briefing=useBriefing(accountId);
  const refresh=()=>{reload(); void briefing.update();};
  const services=data?.overview.services;
  const directory=data?.directory;
  const adminAccess=data?.overview.canManageAdmins;
  const approvals=data?.approvals;
  const awaitingReview=Boolean(approvals?.requests.length);
  const activity=data?.activity;
  const queues=reviewQueues(data ? briefing.value : undefined);
  const urgent=queues?.urgent;
  const total = queues && data?.catalog ? queues.approvals + queues.incidents + data.catalog.pending : null;
  const review={label: urgent ? "Review urgent items" : "Open daily briefing",
    onClick: () => briefing.showQueue(urgent ? "Urgent" : "All")};
  const retry={label:"Refresh overview",onClick:refresh};
  const insight=!queues ? "Refresh the daily briefing to check current priorities."
    : urgent ? `Review ${urgent} overdue or high-priority ${urgent===1?"item":"items"} first. Check ownership before taking action.`
    : queues.unassigned ? "Start with unassigned cases. Check ownership and priority before claiming a case."
    : queues.approvals ? "Check pending staff requests. Confirm eligibility before granting access."
    : "Check the daily briefing for current responsibilities and service alerts.";
  return <Overview assistant={{
    draft: accountId && data?.overview ? { accountId, kind: "quality" } : null,
    scope: JSON.stringify([accountId,adminAccess,queues,briefing.value?.items.map(item=>[item.id,item.status,item.owner])]),
    insight, action: queues ? review : retry,
    prompts: [
      {label:"Prioritize urgent reviews",answer:insight,action:queues ? review : retry},
      {label:"Suggest a reviewer",answer:adminAccess
        ? "Route administrator requests to the primary administrator. For disputed decisions, choose an independent reviewer who was not involved in the original decision."
        : "Use an independent administrator for disputed instructor requests. Administrator grants require the primary administrator.",
        action:{label:"Inspect requests",onClick:()=>navigate("admin-approvals")}},
      {label:"Find unassigned cases",answer:queues
        ? `${queues.unassigned} ${queues.unassigned === 1 ? "case is" : "cases are"} open and unassigned in your queue. Check urgency and conflicts before claiming a case.`
        : "Refresh your briefing to verify the case queue.",
        action:queues ? {label:"Review unassigned cases",onClick:()=>briefing.showQueue("Unassigned")} : retry},
    ],
  }}>
  <div className={`dash-page dash-page--admin ov-stack ${styles.admin}`}>
    <div className={`ov-title ${styles.title}`}>
      <h2>Admin overview</h2>
      {services && <span className={styles.health} data-connected={services.storageConnected}>
        {services.storageConnected ? "Storage connected" : "Storage unavailable"}
      </span>}
    </div>
    <header className={`ov-banner ${styles.hero}`}>
      <div aria-hidden="true" className={`ov-art ${styles.observatory}`}/>
      <div className={`ov-copy ${styles.copy}`}>
        <span className="ov-kicker">Review queue</span>
        <div className={styles.reviews}>
          <strong>{total == null ? "—" : total.toLocaleString("en-US")} open {total === 1 ? "review" : "reviews"}</strong>
          {!!urgent && <span className={styles.urgent}><TriangleAlert size={15}/> {urgent} urgent<span className="studio-sr"> in briefing</span></span>}
        </div>
        {queues && data?.catalog && <p>{queues.approvals} {queues.approvals === 1 ? "approval" : "approvals"} · {data.catalog.pending} content · {queues.incidents} moderation</p>}
        {total === null && <p>{!queues && !error && !briefing.error ? "Checking your review queues and daily briefing." : "Some review counts are unavailable."}</p>}
        <div className="ov-actions">
          {data && <button type="button" className="btn primary" onClick={review.onClick}>{review.label} <ArrowRight size={17}/></button>}
          <button type="button" className={styles.refresh} aria-label="Refresh" title="Refresh" disabled={loading} onClick={refresh}><RefreshCcw size={17}/></button>
        </div>
      </div>
    </header>
    {loading && <StudioLoading>{data ? "Refreshing administration overview…" : "Loading administration overview…"}</StudioLoading>}
    {error && <StudioError title="Administration overview unavailable" message={error} onRetry={refresh} busy={loading}/>}
    {data && <>
      <QueueCards primary={data.overview.canManageAdmins} queues={queues}
        pending={data.catalog?.pending} navigate={navigate} refresh={refresh}/>
      <div className={styles.panels}>
        <SignInTrend analytics={data.analytics} navigate={navigate} refresh={refresh}/>
        <ServiceHealth services={data.overview.services} operations={data.operations} navigate={navigate} refresh={refresh}/>
      </div>
      <section className={`ov-card ${styles.support}`} aria-label="Support and case desk">
        {queues ? <>
          <span><Ticket size={18}/><b>{queues.tickets}</b> open support {queues.tickets === 1 ? "ticket" : "tickets"}</span>
          <button type="button" className={styles.link} onClick={()=>briefing.showQueue("Unassigned")}><Users size={18}/><b>{queues.unassigned}</b> unassigned {queues.unassigned === 1 ? "case" : "cases"}</button>
        </> : <p>Case totals unavailable. Refresh the daily briefing.</p>}
        <button type="button" className={styles.link} onClick={onOpenCases ?? (()=>navigate("admin-security"))}>Case assignments <ArrowRight size={16}/></button>
      </section>
      <div className={styles.heading}>
        <h3>Platform control center</h3>
        <span className="ov-kicker">{adminAccess ? "Primary administrator" : "Authorized administrator"}</span>
      </div>
      <DailyBriefing accountId={accountId} briefing={briefing} navigate={navigate}/>
    <DashboardPanel title="Administration workflow" className={styles.workflow}>
        <DashboardWorkflow steps={[
          {
            id:"requests",title:"Staff access",
            description:adminAccess?"Instructor and administrator applications.":"Instructor applications only.",
            context:approvals?.hasMore?"More accounts to check in Staff Approvals":approvals?`${approvals.requests.length} pending`:"Approvals unavailable",
            attention:awaitingReview,
            actionLabel:"Review requests",onAction:()=>navigate("admin-approvals"),
          },
          {
            id:"accounts",title:"Account permissions",
            description:"Use the exact account email to check a role or change access.",
            context:adminAccess?"Primary admin privileges available":"Administrator grants require primary approval",
            actionLabel:"Manage accounts",onAction:()=>navigate("admin-users"),
          },
          {
            id:"services",title:"Integrations",
            description:"Review account storage, email and AI configuration.",
            context:`AI service · ${configStatus(services?.aiAgentConfigured)} · Sign-in · ${configStatus(services?.accountsConfigured)}`,
            actionLabel:"Open integrations",onAction:()=>navigate("admin-integrations"),
          },
          {
            id:"audit",title:"Permission activity",
            description:"Check recent role, access and profile changes.",
            context:activity?`${activity.events.length} recent event${activity.events.length===1?"":"s"} in the accounts checked`:"Recent activity not available",
            actionLabel:"View activity",onAction:()=>{
              const activityPanel=document.getElementById("admin-permission-activity");
              const history=activityPanel?.closest("details");
              if (history) history.open=true;
              activityPanel?.focus({preventScroll:true});
              activityPanel?.scrollIntoView({behavior:"instant",block:"start"});
            },
          },
          {
            id:"preferences",title:"Workspace appearance",
            description:"Choose your theme, text size and motion preferences.",
            actionLabel:"Open settings",onAction:()=>navigate("settings"),
          },
        ]}/>
    </DashboardPanel>
    <details className={`ov-card ${styles.records}`}>
      <summary>Account directory{directory ? " · " + directory.totalIndexed.toLocaleString("en-US") + " indexed" : " · unavailable"}</summary>
      <DashboardPanel title="Registered accounts" detail={directory ? directory.totalIndexed.toLocaleString("en-US")+" indexed accounts" : "Recently indexed accounts"}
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
    </details>
    <details className={`ov-card ${styles.records}`}>
    <summary>Staff access requests{approvals ? " · " + approvals.requests.length + (approvals.hasMore ? "+" : "") + " pending" : " · unavailable"}</summary>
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
    </details>
    <details className={`ov-card ${styles.records}`}>
    <summary>Permission history{activity ? " · " + activity.events.length + " recent changes" : " · unavailable"}</summary>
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
    </details>
    </>}
  </div></Overview>;
}
