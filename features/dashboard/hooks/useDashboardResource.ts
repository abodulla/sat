"use client";
import {useEffect,useState} from "react";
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
      .catch(e=>{if(live&&!abort.signal.aborted)setError(e instanceof Error?e.message:"Unable to load dashboard.");})
      .finally(()=>{if(live)setLoading(false);});
    return ()=>{live=false;abort.abort();};
  },[loader,version]);
  return {data,error,loading,refresh:()=>setVersion(n=>n+1)};
}
export async function dashboardJson<T>(url:string,signal:AbortSignal):Promise<T>{
  const response=await fetch(url,{cache:"no-store",signal,credentials:"same-origin"});
  const result=await response.json() as T&{error?:string};
  if(!response.ok)throw new Error(result.error??"Dashboard data is unavailable.");
  return result;
}
