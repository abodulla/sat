"use client";
import { briefingOffset, focusBriefingTarget } from "@/features/admin/briefing-target";
import { DateInput } from "@/components/molecules/DateInput";
import {useContext,useEffect,useRef,useState} from "react";
import { OverviewAI } from "@/features/dashboard/components/Overview";
import {ApiError,request} from "@/lib/client/api";
import { dashboardJson } from "@/features/dashboard/hooks/useDashboardResource";
import {ShieldCheck,GraduationCap,RefreshCcw} from "lucide-react";
type Pending={response?:string;priorNote?:string;disputed?:boolean;professionalDetails?:string[];id:string;email:string;name:string;currentRole:string;requestedRole:"admin"|"instructor";requestedAt:string;requestId?:string};
type Inbox={requests:Pending[];nextOffset:number|null;note:string};
const reviewKey = (item: Pending) =>
  JSON.stringify([item.id, item.requestedRole, item.requestedAt, item.requestId]);
const roleLabel = (role: string) => role === "admin" ? "Administrator" :
  role === "center" ? "Learning center" : role.charAt(0).toUpperCase() + role.slice(1);

export function AdminStaffRequestsPanel(){
  const ai = useContext(OverviewAI);
  const [search,setSearch] = useState("");
  const searchField = useRef<HTMLInputElement>(null);
  const [inbox,setInbox]=useState<Inbox|null>(null);
  const term = ai ? search.trim().toLowerCase() : "";
  const rows = (inbox?.requests ?? []).filter(item => !term ||
    [item.name,item.email,roleLabel(item.requestedRole)].some(value=>value.toLowerCase().includes(term)));
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [expiry,setExpiry]=useState<Record<string,string>>({});
  const refresh = useRef<HTMLButtonElement>(null);
  const focusAfterConflict = useRef(false);
  useEffect(() => {
    if (focusAfterConflict.current && !busy && !loading) {
      focusAfterConflict.current = false;
      refresh.current?.focus();
    }
  }, [busy, loading, error]);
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
    const expires = decision === "approve" ? expiry[reviewKey(item)] : "";
    const end = expires ? new Date(expires) : null;
    if (end && !(end.getTime() > Date.now())) {
      setError("Choose a future expiration or clear the date.");
      return;
    }
    const message = decision === "correct"
      ? prompt("What should the instructor correct? Use 5–400 characters. Exclude private student details.")
      : prompt("Reason for " + (decision === "approve" ? "granting " : "declining ") + item.requestedRole + " access (5–240 characters)");
    if (message === null) return;
    const limit = decision === "correct" ? 400 : 240;
    const text = message.trim();
    if (text.length < 5 || text.length > limit) {
      setError(`Enter a reason of 5–${limit} characters.`);
      return;
    }
    const note = decision === "correct" ? text : undefined;
    const reason = decision === "correct" ? undefined : text;
    const verb=decision==="correct"?"request changes to":decision;
    const duration = decision !== "approve" ? "" : end
      ? " Access expires " + end.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "long" }) + "."
      : " No expiration date is set.";
    if(!confirm(`Do you want to ${verb} ${roleLabel(item.requestedRole)} access for ${item.email}? Their current role is ${roleLabel(item.currentRole)}.${duration}`))return;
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
          staffExpiresAt: end?.getTime(),
        });
      else
        await request("/api/admin/access-requests","POST",{
          action:decision,note,reason,id:item.id,...staffReview,
        });
      setNotice(decision==="approve"?"Account approved. They can refresh or sign in again.":decision==="correct"?"Changes requested.":"Request declined.");
      setReload(r=>r+1);
    }catch(err){
      if (err instanceof ApiError && [401,403,404,409,428].includes(err.status)) {
        // The account, request or reviewer may have changed. Require a fresh queue.
        setInbox(null);
        setError(/refresh/i.test(err.message) ? err.message : err.message + " Refresh to see the current queue.");
        focusAfterConflict.current = true;
      } else setError((err as Error).message);
    }
    finally{setBusy(false);}
  }
  return <section className="card" aria-label="Pending staff approvals">
    <div className="card-title">
      <div><h3><ShieldCheck size={19}/> Pending staff approvals</h3>
        <p className="muted">Check the applicant’s identity, requested role and access period.</p></div>
      <button ref={refresh} type="button" className="btn ghost small" disabled={loading||busy} onClick={()=>setReload(r=>r+1)}><RefreshCcw size={16}/> Refresh</button>
    </div>
    {error&&<p className="dash-warning" role="alert">{error}</p>}
    {notice&&<p className="notice" role="status">{notice}</p>}
    {loading?<p className="muted" role="status">Loading access requests…</p>:
      inbox?.requests.length?<div className="role-list">
        {ai && (inbox.requests.length > 1 || !!search) && (
          <div className="approval-search">
            <label className="field">
              Search this page of requests
              <input type="search" ref={searchField} value={search} disabled={busy}
                onChange={event=>setSearch(event.target.value)} placeholder="Name, email or requested role"/>
            </label>
            <span role="status">{rows.length ? rows.length+" of "+inbox.requests.length+" shown" : "No matching requests on this page."}</span>
            {search && <button type="button" className="btn ghost small" disabled={busy}
              onClick={()=>{setSearch("");searchField.current?.focus();}}>Clear search</button>}
          </div>
        )}
        {rows.map(item=><div className="role-list-item" key={reviewKey(item)} ref={node=>focusBriefingTarget(node,"staff:"+(item.requestId??item.id))}>
          <div style={{minWidth:0,flex:"1 1 220px"}}><strong>{item.name}</strong>
            <p>{item.email}</p>
            <p>{roleLabel(item.currentRole)} → {roleLabel(item.requestedRole)}</p>
            <p>Requested <time dateTime={item.requestedAt}>{new Date(item.requestedAt).toLocaleString("en-US")}</time></p>
            <p>{item.requestedRole==="admin"?"Grants administrative review and account management. Primary-only actions remain restricted.":"Grants classroom creation, assignment publishing and grading in owned classes."}</p>
            {item.priorNote&&<p>Requested changes · {item.priorNote}</p>}
            {item.response&&<p>{item.disputed?"Dispute · independent review required":"Revised statement"} · {item.response}</p>}
            {Boolean(item.professionalDetails?.length)&&<p>Applicant statement · {item.professionalDetails?.join(" · ")}</p>}</div>
          <form className="role-actions" aria-label={`Review ${roleLabel(item.requestedRole)} request from ${item.email}`} style={{marginTop:0,minWidth:0}} onSubmit={e=>{e.preventDefault();void review(item,"approve");}}>
            <label className="field" style={{minWidth:0,maxWidth:"100%"}}>Access expires (optional, local time)
              <DateInput withTime disabled={busy} value={expiry[reviewKey(item)]??""}
                onChange={date =>setExpiry({...expiry,[reviewKey(item)]:date})}/>
            </label>
            <button className="btn primary small" type="submit" disabled={busy}>
              {item.requestedRole==="admin"?<ShieldCheck size={15}/>:<GraduationCap size={15}/>} Approve</button>
            {item.requestedRole==="instructor"&&<button type="button" className="btn secondary small" disabled={busy} onClick={()=>void review(item,"correct")}>Request changes</button>}
            <button className="btn secondary small" type="button" data-risk={ai ? "decline" : undefined} disabled={busy} onClick={()=>void review(item,"decline")}>Decline</button>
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
          onClick={()=>{setSearch("");setOffsets(previous => previous.slice(0, -1));}}>
          Previous requests
        </button>
        <button type="button" className="btn secondary small"
          disabled={loading || busy || inbox?.nextOffset == null}
          onClick={() => {
            const next = inbox?.nextOffset;
            if (next != null) {setSearch("");setOffsets(previous => [...previous, next]);}
          }}>
          More requests
        </button>
      </div>
    )}
  </section>;
}
