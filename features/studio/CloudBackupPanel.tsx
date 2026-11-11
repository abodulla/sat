"use client";
import { useEffect, useState } from "react";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import { fileDownload } from "@/lib/client/download";
import type { Data } from "@/lib/core";

type BackupSummary = { date:string; savedAt:string; revision:string };
type BackupDetail = BackupSummary & { data:Data };

export function CloudBackupPanel() {
  const [items,setItems]=useState<BackupSummary[]>([]);
  const [loading,setLoading]=useState(true);
  const [downloading,setDownloading]=useState<string|null>(null);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const refresh=async(signal?:AbortSignal)=>{
    setLoading(true);
    setError("");
    try {
      const response=await fetch("/api/workspace/backups",{
        cache:"no-store",signal,
        headers:{"X-SAT-Request":"1"},
      });
      const result=await response.json() as {
        backups?:BackupSummary[];
        error?:string;
      };
      if(!response.ok)throw Error(result.error??"Cloud backups are unavailable.");
      if(!signal?.aborted)setItems(result.backups??[]);
    }catch(e){
      if(!signal?.aborted)setError(e instanceof Error?e.message:"Could not load backups.");
    }finally{
      if(!signal?.aborted)setLoading(false);
    }
  };

  useEffect(()=>{
    const controller=new AbortController();
    void refresh(controller.signal);
    return ()=>controller.abort();
  },[]);

  const download=async(date:string)=>{
    setDownloading(date);
    setError("");
    setNotice("");
    try {
      const response=await fetch(
        "/api/workspace/backups?date="+encodeURIComponent(date),{
          cache:"no-store",headers:{"X-SAT-Request":"1"},
        },
      );
      const result=await response.json() as {
        backup?:BackupDetail; error?:string;
      };
      if(!response.ok || !result.backup?.data)
        throw Error(result.error??"The chosen backup is unavailable.");
      fileDownload("sat-studio-cloud-"+date+".json",
        JSON.stringify(result.backup.data,null,2));
      setNotice("Backup downloaded. Use Restore from JSON if you choose to restore it.");
    }catch(e){
      setError(e instanceof Error?e.message:"Could not download cloud backup.");
    }finally{setDownloading(null);}
  };

  return (
    <section className="card" style={{marginTop:18}}
      aria-labelledby="daily-cloud-backups-title">
      <div className="card-title">
        <h3 id="daily-cloud-backups-title">
          <ShieldCheck size={18}/> Private cloud recovery snapshots
        </h3>
        <button type="button" className="btn ghost small"
          disabled={loading||Boolean(downloading)} onClick={()=>void refresh()}>
          <RefreshCw size={15}/> Refresh
        </button>
      </div>
      <p className="muted">
        SAT Studio keeps the first successfully saved workspace version each UTC day,
        for up to 14 recent days. There is no snapshot on days when you made no
        saved changes. These private copies exclude active exam access tokens,
        and are not a substitute for independent database backups.
      </p>
      {error&&<p className="notice" role="alert">{error}</p>}
      {notice&&<p className="muted" role="status">{notice}</p>}
      {loading?<p role="status" className="muted">Checking available cloud backups…</p>:
       items.length===0?<p className="muted">
         No historical cloud snapshots available yet. You can always use
         Export JSON backup above.
       </p>:
       <div className="academy-stack">
         {items.map(item=><div className="settings-row" key={item.date}>
           <div>
             <strong>{item.date} (UTC)</strong>
             <p>Saved {new Date(item.savedAt).toLocaleString()}</p>
           </div>
           <button type="button" className="btn secondary small"
             disabled={Boolean(downloading)}
             onClick={()=>void download(item.date)}>
             <Download size={15}/>
             {downloading===item.date?"Downloading…":"Download snapshot"}
           </button>
         </div>)}
       </div>}
    </section>
  );
}
