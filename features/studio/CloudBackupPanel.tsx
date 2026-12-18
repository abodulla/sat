"use client";
import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, ShieldCheck, RotateCcw, Eye, X } from "lucide-react";
import { fileDownload } from "@/lib/client/download";
import { ApiError } from "@/lib/client/api";
import type { Data } from "@/lib/core";

type BackupSummary={date:string;savedAt:string;revision:string};
type BackupDetail=BackupSummary & {data:Data};
type Props={
  data:Data;
  accountId:string;
  onRestore:(date:string,expectedBackupRevision:string)=>Promise<void>;
  restoring:boolean;
  restoreBlocked:boolean;
};

/** Read-only preview first, and an explicitly approved server-side restore.
 * Account ownership and revision concurrency are enforced again by the API.
 */
export function CloudBackupPanel({
  data,accountId,onRestore,restoring,restoreBlocked,
}:Props){
  const { t: ui } = useInterfaceLanguage();
  const [rollback,setRollback]=useState<string>();
  const [items,setItems]=useState<BackupSummary[]>([]);
  const [loading,setLoading]=useState(true);
  const [downloading,setDownloading]=useState<string|null>(null);
  const [previewing,setPreviewing]=useState<string|null>(null);
  const [preview,setPreview]=useState<BackupDetail|null>(null);
  const [confirmation,setConfirmation]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  async function readSnapshot(date:string):Promise<BackupDetail>{
    const response=await fetch("/api/workspace/backups?date="+encodeURIComponent(date),{
      cache:"no-store",headers:{"X-SAT-Request":"1","X-SAT-Account":accountId},
    });
    const payload=await response.json() as {backup?:BackupDetail;error?:string};
    if(!response.ok||!payload.backup?.data||payload.backup.date!==date)
      throw Error(payload.error??"The chosen recovery snapshot is unavailable.");
    return payload.backup;
  }

  const refresh=useCallback(async(signal?:AbortSignal)=>{
    setLoading(true);setError("");
    try{
      const response=await fetch("/api/workspace/backups",{
        cache:"no-store",signal,headers:{"X-SAT-Request":"1","X-SAT-Account":accountId},
      });
      const result=await response.json() as {rollback?:string;backups?:BackupSummary[];error?:string};
      if(!response.ok)throw Error(result.error??"Account snapshots are unavailable.");
      if(!signal?.aborted){setItems(result.backups??[]);setRollback(result.rollback);}
    }catch(e){
      if(!signal?.aborted)setError(e instanceof Error?e.message:"Could not load backups.");
    }finally{
      if(!signal?.aborted)setLoading(false);
    }
  },[accountId]);

  useEffect(()=>{
    const controller=new AbortController();
    void refresh(controller.signal);
    return()=>controller.abort();
  },[refresh]);

  async function download(date:string){
    setDownloading(date);setError("");setNotice("");
    try{
      const snapshot=await readSnapshot(date);
      fileDownload("sat-studio-snapshot-"+date+".json",JSON.stringify(snapshot.data,null,2));
      setNotice("Backup downloaded. Keep the file private. You can also preview and restore this snapshot here.");
    }catch(e){setError(e instanceof Error?e.message:"Could not download backup.");}
    finally{setDownloading(null);}
  }

  async function openPreview(date:string){
    setPreviewing(date);setPreview(null);setError("");setNotice("");setConfirmation("");
    try{
      setPreview(await readSnapshot(date));
    }catch(e){
      setPreview(null);setError(e instanceof Error?e.message:"Could not preview backup.");
    }finally{setPreviewing(null);}
  }

  async function applyRestore(){
    if(!preview||confirmation!=="RESTORE"||restoring||restoreBlocked||data.activeExam)return;
    setError("");setNotice("");
    try{
      await onRestore(preview.date,preview.revision);
      await refresh();
      setNotice("SAT progress restored.");
      setPreview(null);
      setConfirmation("");
    }catch(e){
      // The archived content changed since preview; force a fresh review.
      // This is not a concurrent-workspace conflict and must not lock syncing.
      if(e instanceof ApiError && e.status===412){
        setPreview(null);
        setConfirmation("");
      }
      setError(e instanceof Error?e.message:"The backup could not be restored.");
    }
  }

  const blocked=restoreBlocked||restoring||Boolean(data.activeExam);

  return <section className="card cloud-backups" aria-labelledby="daily-cloud-backups-title">
    <div className="card-title">
      <div>
        <h3 id="daily-cloud-backups-title">
          <ShieldCheck size={18}/> {ui("Account recovery snapshots")}
        </h3>
        <p className="muted">{ui("Preview, download, or restore your saved SAT progress.")}</p>
        {rollback&&<button type="button" className="btn secondary small" disabled={blocked||loading}
          onClick={async()=>{
            if(!confirm("Undo the last restore and return to your previous saved workspace?"))return;
            try{await onRestore("undo",rollback);setRollback(undefined);setPreview(null);setNotice("Previous workspace restored.");}
            catch(e){setError(e instanceof Error?e.message:"Could not undo restore.");}
          }}>{ui("Undo last restore")}</button>}
      </div>
      <button type="button" className="btn ghost small"
        disabled={loading||Boolean(downloading)||restoring} onClick={()=>void refresh()}>
        <RefreshCw size={15}/> {ui("Refresh")}
      </button>
    </div>
    <p className="muted cloud-backups__intro">
      {ui("The last 14 days can include one snapshot per day, taken at the first successful save in UTC. Days without a save have no snapshot. Snapshots exclude unfinished exam access tokens.")}
    </p>
    {error&&<p className="notice" role="alert">{error}</p>}
    {notice&&<p className="muted" role="status">{notice}</p>}
    {loading?<p role="status" className="muted">{ui("Loading account snapshots…")}</p>:
      items.length===0?<p className="muted">{ui("No account snapshots yet. You can export your progress above.")}</p>:
      <div className="academy-stack">
        {items.map(item=><div className="settings-row cloud-backups__row" key={item.date}>
          <div>
            <strong>{item.date} {ui("(UTC)")}</strong>
            <p>{ui("Saved")} {new Date(item.savedAt).toLocaleString()}</p>
          </div>
          <div className="cloud-backups__row-actions">
            <button type="button" className="btn ghost small"
              disabled={restoring||Boolean(previewing)} onClick={()=>void openPreview(item.date)}>
              <Eye size={15}/>{previewing===item.date?ui("Opening…"):ui("Preview backup")}
            </button>
            <button type="button" className="btn secondary small"
              disabled={restoring||Boolean(downloading)}
              onClick={()=>void download(item.date)}>
              <Download size={15}/>
              {downloading===item.date?ui("Downloading…"):ui("Download snapshot")}
            </button>
          </div>
        </div>)}
      </div>}
    {preview&&<section className="cloud-backups__preview" role="region"
      aria-label={ui("Backup restore preview")}>
      <div className="cloud-backups__preview-head">
        <div>
          <span className="tag lime">{ui("RECOVERY PREVIEW")}</span>
          <h4>{ui("Snapshot from")} {preview.date} {ui("(UTC)")}</h4>
          <p className="muted">{ui("Compare what will be restored with your current saved progress.")}</p>
        </div>
        <button type="button" className="btn ghost small"
          disabled={restoring} onClick={()=>{setPreview(null);setConfirmation("");}}>
          <X size={15}/> {ui("Close preview")}
        </button>
      </div>
      <div className="cloud-backups__comparison" aria-label={ui("Snapshot comparison")}>
        {([
          ["SAT target",String(preview.data.target),String(data.target)],
          ["Score records",String(preview.data.tests.length),String(data.tests.length)],
          ["Practice records",String(preview.data.practices.length),String(data.practices.length)],
          ["Study tasks",String(preview.data.tasks.length),String(data.tasks.length)],
        ] as const).map(([label,snapshot,current])=>
          <div className="cloud-backups__compare-item" key={label}>
            <strong>{label}</strong>
            <span>{ui("Backup:")} <b>{snapshot}</b></span>
            <span>{ui("Current:")} <b>{current}</b></span>
          </div>
        )}
      </div>
      <p className="cloud-backups__warning" role="note">
        {ui("Restoring replaces your current SAT scores, practice, study tasks and other saved progress with the historical snapshot. Download your current JSON backup first if you want to keep anything newer. These versions cannot be merged. Completed exams remain in your account history.")}
      </p>
      {blocked&&<p className="notice" role="status">
        {data.activeExam?ui("Finish your active SAT exam before restoring progress.")
          : ui("Wait for saving to finish and resolve any recovery messages first.")}
      </p>}
      <div className="cloud-backups__confirm">
        <label htmlFor="confirm-daily-restore">
          {ui("Type")} <strong>{ui("RESTORE")}</strong> {ui("to confirm replacement")}
        </label>
        <input id="confirm-daily-restore" autoComplete="off"
          value={confirmation} onChange={event=>setConfirmation(event.target.value)}
          disabled={blocked} placeholder={ui("RESTORE")} maxLength={12}/>
        <button type="button" className="btn primary" onClick={()=>void applyRestore()}
          disabled={blocked||confirmation!=="RESTORE"}>
          <RotateCcw size={16}/>
          {restoring?ui("Restoring…"):ui("Restore this backup")}
        </button>
      </div>
    </section>}
  </section>;
}
