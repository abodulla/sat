"use client";
import { CenterReview } from "@/features/center/CenterReview";
import { SponsoredSeats } from "@/features/center/SponsoredSeats";
import {useEffect,useRef,useState} from "react";
import {Building2,ChevronLeft,ChevronRight,RefreshCcw} from "lucide-react";
import {Alert} from "@/components/atoms/Alert";
import {request} from "@/lib/client/api";

type CenterAccount={id:string;name:string;email:string;role:"center";createdAt:string};
type DirectoryResponse={users:CenterAccount[];page:number;limit:number;hasMore:boolean;totalIndexed:number;note:string};
/** Administrator-only, verified-role listing. No student data or consent is exposed here. */
export function AdminCentersDirectoryPanel({accountId}:{accountId?:string|null}){
  const directoryHeading = useRef<HTMLHeadingElement>(null);
  const [page,setPage]=useState(0);
  const [data,setData]=useState<DirectoryResponse|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;
    setLoading(true);setError("");setData(null);
    void request<DirectoryResponse>("/api/admin/centers?page="+page)
      .then(result=>{if(active)setData(result);})
      .catch(err=>{if(active)setError(err instanceof Error?err.message:"Could not load learning centers.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[page,revision]);
  return <section className="card" aria-label="Registered learning centers">
    <div className="card-title">
      <div><h3 ref={directoryHeading} tabIndex={-1}><Building2 size={19}/> Registered learning centers</h3>
        <p className="muted">The directory lists accounts with the learning center role. It does not verify an organization’s identity.</p></div>
      <button className="btn secondary small" type="button" disabled={loading}
        onClick={()=>{ directoryHeading.current?.focus(); setRevision(value=>value+1); }}><RefreshCcw size={15}/> Refresh</button>
    </div>
    {error&&<Alert>{error}</Alert>}
    {loading?<p className="muted" role="status">Loading learning centers…</p>:
      data?.users.length?<div className="role-list">
        {data.users.map(center=><article className="role-list-item" key={center.id}>
          <div style={{minWidth:0}}>
            <strong>{center.name}</strong>
            <p style={{overflowWrap:"anywhere"}}>{center.email}</p>
            <small className="muted">Registered {new Date(center.createdAt).toLocaleDateString("en-US")}</small>
          </div>
          {accountId&&<CenterReview target={center.id} accountId={accountId}/>}
          {accountId&&<SponsoredSeats center={center.id} accountId={accountId}/>}
        </article>)}
      </div>:data&&<p className="muted">No learning center accounts on this page.</p>}
    {(page > 0 || data?.hasMore) && <div className="role-actions" style={{alignItems:"center",justifyContent:"space-between"}}>
      <button type="button" className="btn secondary small" disabled={loading||page===0}
        onClick={()=>{ directoryHeading.current?.focus(); setPage(value=>Math.max(0,value-1)); }}><ChevronLeft size={16}/> Previous</button>
      <span className="muted" aria-live="polite">Page {page+1}{data?" · "+data.totalIndexed+" indexed":""}</span>
      <button type="button" className="btn secondary small" disabled={loading||!data?.hasMore}
        onClick={()=>{ directoryHeading.current?.focus(); setPage(value=>value+1); }}>Next <ChevronRight size={16}/></button>
    </div>}
    {data&&<p className="muted" style={{marginTop:12}}>Missing a center? Look up its exact email in User Management. Older accounts also appear after signing in.</p>}
  </section>;
}
