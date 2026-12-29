"use client";
import {useEffect,useState} from "react";
import {ApiError,workspaceOwner} from "@/lib/client/api";
export type DashboardResource<T>={
  data:T|null;error:string;loading:boolean;refresh:()=>void;
};
export function useDashboardResource<T>(
  loader:(signal:AbortSignal)=>Promise<T>,
):DashboardResource<T>{
  const [data,setData]=useState<T|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    const abort=new AbortController();let live=true;
    setLoading(true);setError("");
    void loader(abort.signal)
      .then(result=>{if(live)setData(result);})
      .catch(e=>{if (live && !abort.signal.aborted) {
        if (e instanceof ApiError && [401,403,409].includes(e.status)) setData(null);
        setError(e instanceof Error?e.message:"Unable to load dashboard.");
      }})
      .finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;abort.abort();};
  },[loader,version]);
  return {data,error,loading,refresh:()=>setVersion(n=>n+1)};
}
export async function dashboardJson<T>(url:string,signal:AbortSignal,accountId?:string|null):Promise<T>{
  const owner=workspaceOwner();
  const deadline = AbortSignal.timeout(15_000);
  let response: Response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.any([signal, deadline]),
      credentials: "same-origin",
      headers: {"X-SAT-Request":"1",...(accountId?{"X-SAT-Account":accountId}:{}),...(owner?{"X-SAT-Owner":owner}:{})},
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(deadline.aborted
      ? "The request took too long. Try refreshing."
      : "Check your connection and try refreshing.");
  }
  if(owner && owner!==workspaceOwner()) throw new ApiError("Workspace changed.",409);
  if(owner && response.status===401) window.dispatchEvent(new Event("sat-session-expired"));
  const result = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!result) throw new Error("Dashboard data is unavailable.");
  if(!response.ok)throw new ApiError(result.error??"Dashboard data is unavailable.", response.status);
  return result;
}
