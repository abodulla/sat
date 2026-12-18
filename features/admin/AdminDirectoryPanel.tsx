"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import {useEffect,useState} from "react";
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
export function AdminDirectoryPanel({onSelect,revision=0}:{
  onSelect:(email:string)=>void|Promise<void>;revision?:number;
}) {
  const { t: ui } = useInterfaceLanguage();
  const [page,setPage]=useState(0);
  const [data,setData]=useState<DirectoryResponse|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let live=true;setLoading(true);setError("");
    void request<DirectoryResponse>("/api/admin/directory?page="+page)
      .then(result=>{if(live)setData(result);})
      .catch(err=>{if(live)setError((err as Error).message);})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[page,revision]);
  return <section className="card" aria-label={ui("Admin account directory")}>
    <div className="card-title">
      <div><h3><UsersRound size={19}/> {ui("Registered accounts")}</h3>
        <p className="muted">{ui("Browse accounts registered or signed in since indexing was enabled.")}</p></div>
      {data&&<span className="tag">{data.totalIndexed} {ui("indexed")}</span>}
    </div>
    {error&&<Alert>{error}</Alert>}
    {loading?<p className="muted" role="status">{ui("Loading registered accounts…")}</p>:
      data?.users.length?<div className="role-list">
        {data.users.map(user=><div className="role-list-item" key={user.id}>
          <div style={{minWidth:0}}>
            <strong>{user.name}</strong>
            <p style={{overflowWrap:"anywhere"}}>{user.email} · {user.role}</p>
          </div>
          <button className="btn secondary small" type="button"
            onClick={()=>void onSelect(user.email)}>{ui("Manage")}</button>
        </div>)}
      </div>:<p className="muted">{ui("No accounts indexed on this page. Use exact-email lookup for older accounts.")}</p>}
    <div className="role-actions" style={{alignItems:"center",justifyContent:"space-between"}}>
      <button type="button" className="btn secondary small" disabled={loading||page===0}
        onClick={()=>setPage(p=>Math.max(0,p-1))}>
        <ChevronLeft size={16}/> {ui("Previous")}
      </button>
      <span className="muted" aria-live="polite">{ui("Page")} {page+1}</span>
      <button type="button" className="btn secondary small" disabled={loading||!data?.hasMore}
        onClick={()=>setPage(p=>p+1)}>
        {ui("Next")} <ChevronRight size={16}/>
      </button>
    </div>
    {data&&<p className="muted" style={{fontSize:12,marginTop:12}}>{data.note}</p>}
  </section>;
}
