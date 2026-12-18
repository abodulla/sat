"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { CenterReview } from "@/features/center/CenterReview";
import { SponsoredSeats } from "@/features/center/SponsoredSeats";
import {useEffect,useState} from "react";
import {Building2,ChevronLeft,ChevronRight,RefreshCcw} from "lucide-react";
import {Alert} from "@/components/atoms/Alert";
import {request} from "@/lib/client/api";

type CenterAccount={id:string;name:string;email:string;role:"center";createdAt:string};
type DirectoryResponse={users:CenterAccount[];page:number;limit:number;hasMore:boolean;totalIndexed:number;note:string};
/** Administrator-only, verified-role listing. No student data or consent is exposed here. */
export function AdminCentersDirectoryPanel({accountId}:{accountId?:string|null}){
  const { t: ui } = useInterfaceLanguage();
  const [page,setPage]=useState(0);
  const [data,setData]=useState<DirectoryResponse|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");
    void request<DirectoryResponse>("/api/admin/centers?page="+page)
      .then(result=>{if(active)setData(result);})
      .catch(err=>{if(active)setError(err instanceof Error?err.message:"Could not load learning centers.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[page,revision]);
  return <section className="card" aria-label={ui("Registered learning centers")}>
    <div className="card-title">
      <div><h3><Building2 size={19}/> {ui("Registered learning centers")}</h3>
        <p className="muted">{ui("Verified center accounts indexed by SAT Studio. This directory does not grant access to private classrooms or student records.")}</p></div>
      <button className="btn secondary small" type="button" disabled={loading}
        onClick={()=>setRevision(value=>value+1)}><RefreshCcw size={15}/> {ui("Refresh")}</button>
    </div>
    {error&&<Alert>{error}</Alert>}
    {loading?<p className="muted" role="status">{ui("Loading learning centers…")}</p>:
      data?.users.length?<div className="role-list">
        {data.users.map(center=><article className="role-list-item" key={center.id}>
          <div style={{minWidth:0}}>
            <strong>{center.name}</strong>
            <p style={{overflowWrap:"anywhere"}}>{center.email}</p>
            <small className="muted">{ui("Registered")} {new Date(center.createdAt).toLocaleDateString()}</small>
          </div>
          {accountId&&<CenterReview target={center.id} accountId={accountId}/>}
          {accountId&&<SponsoredSeats center={center.id} accountId={accountId}/>}
          <span className="tag">{ui("Learning center")}</span>
        </article>)}
      </div>:<p className="muted">{ui("No indexed learning center accounts on this page.")}</p>}
    <div className="role-actions" style={{alignItems:"center",justifyContent:"space-between"}}>
      <button type="button" className="btn secondary small" disabled={loading||page===0}
        onClick={()=>setPage(value=>Math.max(0,value-1))}><ChevronLeft size={16}/> {ui("Previous")}</button>
      <span className="muted" aria-live="polite">{ui("Page")} {page+1}{data?" · "+data.totalIndexed+" indexed":""}</span>
      <button type="button" className="btn secondary small" disabled={loading||!data?.hasMore}
        onClick={()=>setPage(value=>value+1)}>{ui("Next")} <ChevronRight size={16}/></button>
    </div>
    {data&&<p className="muted" style={{fontSize:12,marginTop:12}}>{data.note}</p>}
  </section>;
}
