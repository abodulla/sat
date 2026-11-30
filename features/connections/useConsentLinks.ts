"use client";
import {useEffect,useState} from "react";
import {request} from "@/lib/client/api";
import type {ConsentKind} from "@/lib/domain/consent-links";
import type {ConsentLink,ConsentResponse} from "./types";

type Toast=(message:string,error?:boolean)=>void;
export function useConsentLinks(kind:ConsentKind,onToast:Toast){
  const [links,setLinks]=useState<ConsentLink[]>([]);
  const [view,setView]=useState<ConsentResponse["view"]>("outgoing");
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [version,setVersion]=useState(0);
  const refresh=()=>setVersion(v=>v+1);
  useEffect(()=>{
    let mounted=true;
    setLoading(true);setError("");
    void request<ConsentResponse>("/api/consent-links?kind="+kind)
      .then(result=>{if(mounted){setLinks(result.links);setView(result.view);}})
      .catch(err=>{if(mounted)setError(err instanceof Error?err.message:"Connections unavailable.");})
      .finally(()=>{if(mounted)setLoading(false);});
    return()=>{mounted=false;};
  },[kind,version]);
  async function mutate(action:string,payload:Record<string,unknown>){
    if(busy)return false;
    setBusy(true);setError("");
    try{
      const reply=await request<{message?:string;status?:string}>(
        "/api/consent-links","POST",{kind,action,...payload});
      onToast(reply.message??"Connection updated.");
      refresh();return true;
    }catch(err){
      const message=err instanceof Error?err.message:"Could not update connection.";
      setError(message);onToast(message,true);return false;
    }finally{setBusy(false);}
  }
  return {links,view,loading,error,busy,refresh,mutate};
}
