"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useEffect,useState} from "react";
import {request} from "@/lib/client/api";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import {ShieldCheck,GraduationCap,RefreshCcw} from "lucide-react";
type Pending={professionalDetails?:string[];id:string;email:string;name:string;currentRole:string;requestedRole:"admin"|"instructor";requestedAt:string;requestId?:string};
type Inbox={requests:Pending[];nextOffset:number|null;note:string};

export function AdminStaffRequestsPanel(){
  const { t: ui } = useInterfaceLanguage();
  const [inbox,setInbox]=useState<Inbox|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [reload,setReload]=useState(0);
  const [offsets, setOffsets] = useState([0]);
  const offset = offsets.at(-1) ?? 0;
  useEffect(()=>{
    let live=true;setLoading(true);setError("");setInbox(null);
    const abort = new AbortController();
    void dashboardJson<Inbox>(`/api/admin/access-requests?offset=${offset}`, abort.signal)
      .then(data=>{if(live)setInbox(data);})
      .catch(err=>{if(live)setError((err as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;abort.abort();};
  },[offset,reload]);
  async function review(item:Pending,decision:"approve"|"decline"){
    const verb=decision==="approve"?"approve":"decline";
    if(!confirm(`Do you want to ${verb} ${item.requestedRole} access for ${item.email}?`))return;
    setBusy(true);setError("");setNotice("");
    try{
      const staffReview={
        expectedRole:item.requestedRole,
        expectedRequestedAt:item.requestedAt,
        expectedRequestId:item.requestId,
      };
      if(decision==="approve")
        await request("/api/admin/users","POST",{
          email:item.email,role:item.requestedRole,targetAccountId:item.id,staffReview,
        });
      else
        await request("/api/admin/access-requests","POST",{
          action:"decline",id:item.id,...staffReview,
        });
      setNotice(decision==="approve"?"Account approved. They can refresh or sign in again.":"Request declined.");
      setReload(r=>r+1);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="card" aria-label={ui("Pending staff approvals")}>
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> {ui("Pending staff approvals")}</h3>
        <p className="muted">{ui("Review the requested role before approving or declining access.")}</p></div>
      <button type="button" className="btn ghost small" disabled={loading||busy} onClick={()=>setReload(r=>r+1)}><RefreshCcw size={16}/> {ui("Refresh")}</button>
    </div>
    {error&&<p className="dash-warning" role="alert">{error}</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {loading?<p className="muted" role="status">{ui("Loading access requests…")}</p>:
      inbox?.requests.length?<div className="role-list">
        {inbox.requests.map(item=><div className="role-list-item" key={item.id}>
          <div style={{minWidth:0,flex:"1 1 220px"}}><strong>{item.name}</strong>
            <p>{item.email} {ui("· Requests")} {item.requestedRole} {ui("· Current:")} {item.currentRole}</p>
            {Boolean(item.professionalDetails?.length)&&<p>{ui("Applicant statement ·")} {item.professionalDetails?.join(" · ")}</p>}</div>
          <div className="role-actions" style={{marginTop:0}}>
            <button className="btn primary small" type="button" disabled={busy} onClick={()=>void review(item,"approve")}>
              {item.requestedRole==="admin"?<ShieldCheck size={15}/>:<GraduationCap size={15}/>} {ui("Approve")}</button>
            <button className="btn secondary small" type="button" disabled={busy} onClick={()=>void review(item,"decline")}>{ui("Decline")}</button>
          </div>
        </div>)}
      </div>:inbox&&<p className="muted">
        {inbox.nextOffset !== null || offset > 0
          ? ui("No pending requests in this part of the queue.")
          : ui("No staff requests pending your approval.")}
      </p>}
    {inbox && <p className="dash-subtext">{inbox.note}</p>}
    {(offset > 0 || inbox?.nextOffset != null) && (
      <div className="role-actions">
        <button type="button" className="btn secondary small"
          disabled={loading || busy || offset === 0}
          onClick={() => setOffsets(previous => previous.slice(0, -1))}>
          {ui("Previous requests")}
        </button>
        <button type="button" className="btn secondary small"
          disabled={loading || busy || inbox?.nextOffset == null}
          onClick={() => {
            const next = inbox?.nextOffset;
            if (next != null) setOffsets(previous => [...previous, next]);
          }}>
          {ui("More requests")}
        </button>
      </div>
    )}
  </section>;
}
