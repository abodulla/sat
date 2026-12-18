"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useEffect,useState} from "react";
import {request} from "@/lib/client/api";
import type {AccountRole} from "@/lib/roles";
import type {RequestedStaffRole,StaffAccessRequest} from "@/lib/domain/staff-requests";
import {ShieldCheck,GraduationCap,X} from "lucide-react";
type Status={accountId:string;invitationRequired:boolean;invitation:{id:string;expires:number}|null;role:AccountRole;request:StaffAccessRequest|null};

export function RequestAccessPanel(){
  const { t: ui,ar } = useInterfaceLanguage();
  const [value,setValue]=useState<Status|null>(null);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  useEffect(()=>{
    let live=true;
    void request<Status>("/api/access-requests")
      .then(result=>{if(live)setValue(result);})
      .catch(err=>{if(live)setError((err as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[]);
  async function submit(role:RequestedStaffRole){
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{request:StaffAccessRequest}>("/api/access-requests","POST",{role,...(role==="admin"&&value?.invitation?{invitation:value.invitation.id}:{})},{accountId:value?.accountId});
      setValue(v=>v?{...v,...(role==="admin"?{invitation:null}:{}),request:result.request}:v);
      setNotice("Request submitted. Your role will not change until it is approved.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  async function cancel(){
    setBusy(true);setError("");setNotice("");
    try{
      const result=await request<{request:StaffAccessRequest|null}>("/api/access-requests","DELETE",{
        expectedRole:value?.request?.role,
        expectedRequestedAt:value?.request?.requestedAt,
        expectedRequestId:value?.request?.requestId,
      },{accountId:value?.accountId});
      setValue(v=>v?{...v,request:result.request}:v);
      setNotice("Request cancelled.");
    }catch(err){setError((err as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="card dash-staff-request" aria-label={ui("Request staff access")}>
    <div className="card-title"><h3><ShieldCheck size={19}/> {ui("Request staff access")}</h3></div>
    <p className="muted">{ui("An administrator can approve instructor access. Only the primary administrator can approve administrator access.")}</p>
    {error&&<p role="alert" className="dash-warning">{ui(error)}</p>}
    {notice&&<p role="status" className="notice">{ui(notice)}</p>}
    {loading?<p className="muted" role="status">{ui("Checking your access…")}</p>:
      value?.request?.status==="pending"?<div className="dash-staff-pending">
        <div><strong>{value.request.role==="admin"?ui("Admin"):ui("Instructor")} {ui("request pending")}</strong>
          <p className="muted">{ui("Waiting for")} {value.request.role==="admin"?ui("primary Admin"):ui("an authorized Admin")} {ui("approval.")}</p>
        </div><button type="button" className="btn secondary small" disabled={busy} onClick={()=>void cancel()}><X size={15}/> {ui("Cancel request")}</button>
      </div>:
      <div className="role-actions">
        {value?.invitation&&<p>{ar?"لديك دعوة داخلية للإدارة. قبولها يرسل طلبًا للمراجعة المستقلة. تنتهي في ":"You have an internal invitation. Accepting it requests independent approval. It expires "}{new Date(value.invitation.expires).toLocaleString(ar?"ar":undefined)}</p>}
        {value?.invitationRequired&&!value.invitation&&<p>{ar?"يلزم ترشيح داخلي لتقديم طلب الإدارة.":"Administrator requests require an internal nomination."}</p>}
        {value?.role==="student"&&<button className="btn secondary" type="button" disabled={busy} onClick={()=>void submit("instructor")}><GraduationCap size={16}/> {ui("Request Instructor")}</button>}
        {(value?.role==="student"||value?.role==="instructor")&&(!value.invitationRequired||value.invitation)&&
          <button type="button" className="btn ghost" disabled={busy} onClick={()=>void submit("admin")}><ShieldCheck size={16}/> {value.invitation?(ar?"قبول الدعوة وطلب المراجعة":"Accept invitation and request review"):ui("Request Admin")}</button>}
      </div>}
    {value?.request&&value.request.status!=="pending"&&<p className="muted" role="status">
      {ui("Last request:")} {value.request.role} — {value.request.status}.
      {value.request.status==="approved"?" " + ui("Refresh or sign in again to see your dashboard."):""}
    </p>}
    <p className="muted" style={{fontSize:12}}>{ui("Your existing SAT results and progress remain private and saved if your role changes.")}</p>
  </section>;
}
