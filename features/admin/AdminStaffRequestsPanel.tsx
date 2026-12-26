"use client";
import { briefingOffset, focusBriefingTarget } from "@/features/admin/briefing-target";
import { DateInput } from "@/components/molecules/DateInput";
import {useEffect,useState} from "react";
import {request} from "@/lib/client/api";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import {ShieldCheck,GraduationCap,RefreshCcw} from "lucide-react";
type Pending={response?:string;priorNote?:string;disputed?:boolean;professionalDetails?:string[];id:string;email:string;name:string;currentRole:string;requestedRole:"admin"|"instructor";requestedAt:string;requestId?:string};
type Inbox={requests:Pending[];nextOffset:number|null;note:string};

export function AdminStaffRequestsPanel(){
  const [inbox,setInbox]=useState<Inbox|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [expiry,setExpiry]=useState<Record<string,string>>({});
  const [reload,setReload]=useState(0);
  const [offsets, setOffsets] = useState(()=>briefingOffset()?[0,briefingOffset()]:[0]);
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
  async function review(item:Pending,decision:"approve"|"decline"|"correct"){
    const note=decision==="correct"?prompt("What should the instructor correct? Use 5–400 characters. Exclude private student details."):undefined;
    if(note===null)return;
    const reason=decision==="correct"?undefined:prompt("Reason for "+(decision==="approve"?"granting ":"declining ")+item.requestedRole+" access (5–240 characters)");
    if(reason===null)return;
    if(reason!==undefined&&reason.trim().length<5){setError("Enter a reason of at least five characters.");return;}
    const verb=decision==="correct"?"request changes to":decision;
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
          email:item.email,role:item.requestedRole,targetAccountId:item.id,staffReview,reason,
          staffExpiresAt: expiry[item.requestId??item.id] ? new Date(expiry[item.requestId??item.id]).getTime() : undefined,
        });
      else
        await request("/api/admin/access-requests","POST",{
          action:decision,note,reason,id:item.id,...staffReview,
        });
      setNotice(decision==="approve"?"Account approved. They can refresh or sign in again.":decision==="correct"?"Changes requested.":"Request declined.");
      setReload(r=>r+1);
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="card" aria-label="Pending staff approvals">
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> Pending staff approvals</h3>
        <p className="muted">Review the requested role before approving or declining access.</p></div>
      <button type="button" className="btn ghost small" disabled={loading||busy} onClick={()=>setReload(r=>r+1)}><RefreshCcw size={16}/> Refresh</button>
    </div>
    {error&&<p className="dash-warning" role="alert">{error}</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {loading?<p className="muted" role="status">Loading access requests…</p>:
      inbox?.requests.length?<div className="role-list">
        {inbox.requests.map(item=><div className="role-list-item" key={item.id} ref={node=>focusBriefingTarget(node,"staff:"+(item.requestId??item.id))}>
          <div style={{minWidth:0,flex:"1 1 220px"}}><strong>{item.name}</strong>
            <p>{item.email} · Requests {item.requestedRole} · Current: {item.currentRole}</p>
            <p>{item.requestedRole==="admin"?"Grants administrative review and account management. Primary-only actions remain restricted.":"Grants classroom creation, assignment publishing and grading in owned classes."}</p>
            {item.priorNote&&<p>Requested changes · {item.priorNote}</p>}
            {item.response&&<p>{item.disputed?"Dispute · independent review required":"Revised statement"} · {item.response}</p>}
            {Boolean(item.professionalDetails?.length)&&<p>Applicant statement · {item.professionalDetails?.join(" · ")}</p>}</div>
          <form className="role-actions" style={{marginTop:0}} onSubmit={e=>{e.preventDefault();void review(item,"approve");}}>
            <label className="field">Access expires (optional, local time)
              <DateInput withTime disabled={busy} value={expiry[item.requestId??item.id]??""}
                onChange={date =>setExpiry({...expiry,[item.requestId??item.id]:date})}/>
            </label>
            <button className="btn primary small" type="submit" disabled={busy}>
              {item.requestedRole==="admin"?<ShieldCheck size={15}/>:<GraduationCap size={15}/>} Approve</button>
            {item.requestedRole==="instructor"&&<button type="button" className="btn secondary small" disabled={busy} onClick={()=>void review(item,"correct")}>Request changes</button>}
            <button className="btn secondary small" type="button" disabled={busy} onClick={()=>void review(item,"decline")}>Decline</button>
          </form>
        </div>)}
      </div>:inbox&&<p className="muted">
        {inbox.nextOffset !== null || offset > 0
          ? "No pending requests in this part of the queue."
          : "No staff requests pending your approval."}
      </p>}
    {inbox && <p className="dash-subtext">{inbox.note}</p>}
    {(offset > 0 || inbox?.nextOffset != null) && (
      <div className="role-actions">
        <button type="button" className="btn secondary small"
          disabled={loading || busy || offset === 0}
          onClick={() => setOffsets(previous => previous.slice(0, -1))}>
          Previous requests
        </button>
        <button type="button" className="btn secondary small"
          disabled={loading || busy || inbox?.nextOffset == null}
          onClick={() => {
            const next = inbox?.nextOffset;
            if (next != null) setOffsets(previous => [...previous, next]);
          }}>
          More requests
        </button>
      </div>
    )}
  </section>;
}
