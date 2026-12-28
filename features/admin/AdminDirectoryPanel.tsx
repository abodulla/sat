"use client";
import {useEffect,useRef,useState} from "react";
import {Alert} from "@/components/atoms/Alert";
import {request} from "@/lib/client/api";
import type {AccountRole} from "@/lib/roles";
import {ChevronLeft,ChevronRight,UsersRound} from "lucide-react";

type DirectoryUser={id:string;email:string;name:string;createdAt:string;role:AccountRole};
type DirectoryResponse={
  users:DirectoryUser[];page:number;limit:number;hasMore:boolean;
  totalIndexed:number;note:string;
};
/** Admin-only server backed listing; intentionally avoids exposing public user search. */
export function AdminDirectoryPanel({onSelect,revision=0,busy}:{
  onSelect:(email:string)=>void|Promise<void>;revision?:number;busy:boolean;
}) {
  const directoryHeading = useRef<HTMLHeadingElement>(null);
  const [page,setPage]=useState(0);
  const [data,setData]=useState<DirectoryResponse|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    let live=true;setLoading(true);setError("");setData(null);
    void request<DirectoryResponse>("/api/admin/directory?page="+page)
      .then(result=>{if(live)setData(result);})
      .catch(err=>{if(live)setError((err as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[page,revision,retry]);
  return <section className="card" aria-label="Admin account directory">
    <div className="card-title">
      <div><h3 ref={directoryHeading} tabIndex={-1}><UsersRound size={19}/> Registered accounts</h3>
        <p className="muted">If an account is missing, search by its registered email above.</p></div>
      {data&&<div className="role-actions">
        <span className="tag">{data.totalIndexed} indexed</span>
        <button type="button" className="btn secondary small" disabled={loading}
          onClick={()=>{ directoryHeading.current?.focus(); setRetry(value=>value+1); }}>Refresh directory</button>
      </div>}
    </div>
    {error&&<><Alert>{error}</Alert>
      <button type="button" className="btn secondary small" onClick={()=>{ directoryHeading.current?.focus(); setRetry(value=>value+1); }}>Retry directory</button>
    </>}
    {loading?<p className="muted" role="status">Loading registered accounts…</p>:
      data?.users.length?<div className="role-list">
        {data.users.map(user=><div className="role-list-item" key={user.id}>
          <div style={{minWidth:0}}>
            <strong>{user.name}</strong>
            <p style={{overflowWrap:"anywhere"}}>{user.email ? user.email+" · "+user.role : "Access removed"}</p>
          </div>
          {user.email && <button className="btn secondary small" type="button" disabled={busy}
            onClick={()=>void onSelect(user.email)}>Manage</button>}
        </div>)}
      </div>:data&&<p className="muted">No accounts on this page.</p>}
    <div className="role-actions" style={{alignItems:"center",justifyContent:"space-between"}}>
      <button type="button" className="btn secondary small" disabled={loading||page===0}
        onClick={()=>{ directoryHeading.current?.focus(); setPage(p=>Math.max(0,p-1)); }}>
        <ChevronLeft size={16}/> Previous
      </button>
      <span className="muted" aria-live="polite">Page {page+1}</span>
      <button type="button" className="btn secondary small" disabled={loading||!data?.hasMore}
        onClick={()=>{ directoryHeading.current?.focus(); setPage(p=>p+1); }}>
        Next <ChevronRight size={16}/>
      </button>
    </div>
    {data&&<p className="muted" style={{fontSize:12,marginTop:12}}>{data.note}</p>}
  </section>;
}
