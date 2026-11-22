"use client";
import {RefreshCcw,ShieldCheck,UserRoundCheck,UserRoundX} from "lucide-react";
import {useConsentLinks} from "./useConsentLinks";
import type {ConsentKind} from "@/lib/domain/consent-links";

export function IncomingConnections({kind,onToast}:{
  kind:ConsentKind;onToast:(message:string,error?:boolean)=>void;
}){
  const {links,loading,error,busy,refresh,mutate}=useConsentLinks(kind,onToast);
  const parent=kind==="parent";
  const decide=(action:"approve"|"decline"|"revoke",id:string)=>{
    if(!window.confirm("Confirm "+action+" for this "+(parent?"parent":"learning center")+"?"))return;
    void mutate(action,{requesterId:id});
  };
  return <div className="role-operation-page">
    <header className="role-operation-header"><div>
      <span className="role-operation-eyebrow">
        {parent?"STUDENT ACCOUNT":"INSTRUCTOR ACCOUNT"} / PRIVACY
      </span>
      <h2>{parent?"Parent Connections":"Center Invitations"}</h2>
      <p>{parent
        ?"A parent sees only your aggregate study progress after you approve. You can revoke access."
        :"A center sees only your class-level counts and session dates after you approve. It cannot edit your classrooms."}</p>
    </div><button className="btn secondary" type="button" onClick={refresh} disabled={busy||loading}>
      <RefreshCcw size={16}/> Refresh
    </button></header>
    <section className="card consent-safety-intro">
      <ShieldCheck size={19}/><div>
        <strong>Approval is always your decision.</strong>
        <p>{parent
          ?"Only connect with a parent or guardian you recognize. No answers, personal notes or saved questions are shared."
          :"Only accept an organization you trust. It cannot see student rosters, individual grades or question answers."}</p>
      </div>
    </section>
    {error&&<p role="alert" className="dash-warning">{error}</p>}
    {loading&&<p className="card role-operation-status" role="status">Loading connection requests…</p>}
    {!loading&&links.length===0&&<p className="card role-operation-status">
      {parent?"No parents have requested access yet. A parent can request a connection using your SAT Studio email.":
        "No centers have invited you. A center can send an invitation to your registered instructor email."}
    </p>}
    {!loading&&<div className="role-operation-cards">
      {links.map(item=><article className="card consent-link-card" key={item.id}>
        <div className="consent-link-primary">
          <span className="role-operation-avatar" aria-hidden="true">{(item.name??item.email).slice(0,2).toUpperCase()}</span>
          <div><strong>{item.name??item.email}</strong>
            <small>{item.email}</small>
            <small>Requested {new Date(item.requestedAt).toLocaleDateString()}</small>
          </div>
          <span className={"consent-status "+item.status}>{item.status}</span>
        </div>
        <div className="consent-link-actions">
          {item.status==="pending"&&<>
            <button type="button" className="btn primary small" disabled={busy} onClick={()=>decide("approve",item.id)}>
              <UserRoundCheck size={15}/> Approve
            </button>
            <button type="button" className="btn secondary small" disabled={busy} onClick={()=>decide("decline",item.id)}>
              <UserRoundX size={15}/> Decline
            </button>
          </>}
          {item.status==="approved"&&<button type="button" className="btn secondary small" disabled={busy}
            onClick={()=>decide("revoke",item.id)}>Revoke access</button>}
          {item.status!=="approved"&&item.status!=="pending"&&
            <small className="muted">This connection is inactive.</small>}
        </div>
      </article>)}
    </div>}
  </div>;
}
