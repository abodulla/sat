"use client";
import {useEffect,useState} from "react";
import {Activity,Database,KeyRound,RefreshCcw,ShieldCheck} from "lucide-react";
import {dashboardJson} from "@/features/dashboard/hooks/useDashboardResource";
import {AdminStaffRequestsPanel} from "./AdminStaffRequestsPanel";

type Screen="approvals"|"activity"|"security";
type Change={id:string;at:string;targetName:string;actorRef:string;
  beforeRole:string;afterRole:string;changedFields:string[]};
type ActivityResponse={events:Change[];accountsInspected:number;
  scannedChangeCount:number;hasMore:boolean;note:string};
type SecurityResponse={canManageAdmins:boolean;
  services:{accountsConfigured:boolean;storageConnected:boolean;storageProvider:string;aiAgentConfigured:boolean};
  permissions:{administrator:string;instructor:string;student:string};
  note:string;};
const TITLES:Record<Screen,string>={
  approvals:"Staff Approvals",activity:"Permission Activity",security:"Security Center",
};

/** Operational pages use protected admin endpoints, never browser demo data. */
export function AdminOperationsPage({screen}:{screen:Screen}){
  const [version,setVersion]=useState(0);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [activity,setActivity]=useState<ActivityResponse|null>(null);
  const [security,setSecurity]=useState<SecurityResponse|null>(null);
  useEffect(()=>{
    if(screen==="approvals")return;
    const controller=new AbortController();
    setLoading(true);setError("");
    const uri=screen==="activity"?"/api/admin/activity":"/api/admin/overview";
    void dashboardJson<ActivityResponse|SecurityResponse>(uri,controller.signal)
      .then(data=>{
        if(controller.signal.aborted)return;
        if(screen==="activity")setActivity(data as ActivityResponse);
        else setSecurity(data as SecurityResponse);
      })
      .catch(err=>{
        if(!controller.signal.aborted)setError(err instanceof Error?err.message:"Administrative data unavailable.");
      })
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[screen,version]);
  return <div className="role-operation-page">
    <header className="role-operation-header">
      <div>
        <span className="role-operation-eyebrow">ADMINISTRATION / SAT STUDIO</span>
        <h2>{TITLES[screen]}</h2>
        <p>{screen==="approvals"
          ?"Review staff access requests. Approval requires an authorized administrator."
          :screen==="activity"
          ?"Review actual recent indexed-account permission changes and their audit limits."
          :"Review live account, storage and permission status before production release."}</p>
      </div>
      {screen!=="approvals"&&<button className="btn secondary" type="button"
        disabled={loading} onClick={()=>setVersion(v=>v+1)}>
        <RefreshCcw size={16}/> Refresh
      </button>}
    </header>
    {screen==="approvals"&&<AdminStaffRequestsPanel/>}
    {loading&&<p className="card role-operation-status" role="status">Loading verified records…</p>}
    {error&&<p className="dash-warning" role="alert">{error}</p>}
    {!loading&&!error&&screen==="activity"&&activity&&<>
      <div className="role-operation-metrics">
        <div className="card"><span>Accounts inspected</span><strong>{activity.accountsInspected}</strong></div>
        <div className="card"><span>Changes scanned</span><strong>{activity.scannedChangeCount}</strong></div>
        <div className="card"><span>Visible events</span><strong>{activity.events.length}</strong></div>
      </div>
      <section className="card role-operation-security">
        <h3>Recent permission changes</h3>
        <p className="muted">{activity.note}</p>
        {activity.hasMore&&<p className="notice">Additional indexed accounts are outside this bounded sample.</p>}
        {activity.events.length?<div className="role-operation-cards">
          {activity.events.map(item=><article className="role-operation-row" key={item.id}>
            <span className="role-operation-avatar"><Activity size={19}/></span>
            <div><strong>{item.targetName}</strong>
              <small>{item.changedFields.includes("role")
                ?item.beforeRole+" → "+item.afterRole:"Account details updated"}</small>
              <small><time dateTime={item.at}>{new Date(item.at).toLocaleString()}</time>
                {" · "}Actor reference {item.actorRef}</small>
            </div>
          </article>)}
        </div>:<p className="role-operation-status">No recent changes in this indexed sample.</p>}
      </section>
    </>}
    {!loading&&!error&&screen==="security"&&security&&<>
      <div className="role-operation-metrics">
        <div className="card"><span><KeyRound size={15}/> Accounts</span>
          <strong>{security.services.accountsConfigured?"Configured":"Not configured"}</strong></div>
        <div className="card"><span><Database size={15}/> Storage</span>
          <strong>{security.services.storageConnected?"Connected":"Unavailable"}</strong></div>
        <div className="card"><span><ShieldCheck size={15}/> Admin grants</span>
          <strong>{security.canManageAdmins?"Primary admin authorized":"Primary approval required"}</strong></div>
      </div>
      <section className="card role-operation-security">
        <h3>Verified service configuration</h3>
        <dl>
          <div><dt>Storage provider</dt><dd>{security.services.storageProvider||"Not available"}</dd></div>
          <div><dt>AI study service</dt><dd>{security.services.aiAgentConfigured?"Configured":"Not configured"}</dd></div>
          <div><dt>Account service</dt><dd>{security.services.accountsConfigured?"Configured":"Not configured"}</dd></div>
        </dl>
        <p className="muted">This is live configuration status, not proof of a successful backup restore or security audit.</p>
      </section>
      <section className="card role-operation-security">
        <h3>Private role boundaries</h3>
        <dl>
          <div><dt>Administrator</dt><dd>{security.permissions.administrator}</dd></div>
          <div><dt>Instructor</dt><dd>{security.permissions.instructor}</dd></div>
          <div><dt>Student</dt><dd>{security.permissions.student}</dd></div>
        </dl>
        <p className="muted">{security.note}</p>
      </section>
    </>}
  </div>;
}
