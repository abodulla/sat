"use client";
import { displayDate } from "@/lib/client/format";
import { useCallback, useEffect, useRef, useState } from "react";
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
  const [rollback,setRollback]=useState<string>();
  const [items,setItems]=useState<BackupSummary[] | null>(null);
  const [loading,setLoading]=useState(true);
  const [downloading,setDownloading]=useState<string|null>(null);
  const [previewing,setPreviewing]=useState<string|null>(null);
  const [preview,setPreview]=useState<BackupDetail|null>(null);
  const [confirmation,setConfirmation]=useState("");
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");

  const previewHeading = useRef<HTMLHeadingElement>(null);
  const previewTrigger = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);

  function closePreview() {
    if (restoring) return;
    setPreview(null);
    setConfirmation("");
    previewTrigger.current?.focus();
  }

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
    setLoading(true);setError("");setNotice("");setItems(null);setRollback(undefined);
    setPreview(null);setConfirmation("");
    try{
      const response=await fetch("/api/workspace/backups",{
        cache:"no-store",signal,headers:{"X-SAT-Request":"1","X-SAT-Account":accountId},
      });
      const result=await response.json() as {rollback?:string;backups?:BackupSummary[];error?:string};
      if(!response.ok)throw Error(result.error??"Account snapshots are unavailable.");
      if(!Array.isArray(result.backups)) throw Error("Could not read your snapshots. Refresh to try again.");
      if(!signal?.aborted){setItems(result.backups);setRollback(result.rollback);}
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

  async function openPreview(date:string, trigger: HTMLButtonElement){
    previewTrigger.current = trigger;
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
          <ShieldCheck size={18}/> Account recovery snapshots
        </h3>
        {rollback&&<button type="button" className="btn secondary small" disabled={blocked||loading}
          onClick={async()=>{
            if(!confirm("Undo the last restore and return to your previous saved workspace?"))return;
            try{await onRestore("undo",rollback);setRollback(undefined);setPreview(null);setNotice("Previous workspace restored.");}
            catch(e){setError(e instanceof Error?e.message:"Could not undo restore.");}
          }}>Undo last restore</button>}
      </div>
      <button type="button" className="btn ghost small"
        disabled={loading||Boolean(downloading)||Boolean(previewing)||restoring} onClick={()=>void refresh()}>
        <RefreshCw size={15}/> Refresh
      </button>
    </div>
    <p className="muted cloud-backups__intro">
      Choose a date to compare with your current progress. Each snapshot records the
      first save of that day (UTC) in the last 14 days. Days without a save have no snapshot. Unfinished exams are excluded.
    </p>
    {error&&<p className="notice" role="alert">{error}</p>}
    {notice&&<p className="muted" role="status">{notice}</p>}
    {loading?<p role="status" className="muted">Loading account snapshots…</p>:
      !items ? null : items.length===0?<p className="muted">No account snapshots yet. You can export your progress above.</p>:
      <div className="academy-stack">
        {items.map(item=><div className="settings-row cloud-backups__row" key={item.date}>
          <div>
            <strong>{displayDate(item.date)} (UTC)</strong>
            <p>Saved {new Date(item.savedAt).toLocaleString("en-US")}</p>
          </div>
          <div className="cloud-backups__row-actions">
            <button type="button" className="btn ghost small"
              aria-label={`Preview backup for ${displayDate(item.date)} UTC`}
              aria-expanded={preview?.date === item.date}
              disabled={restoring||Boolean(previewing)} onClick={event=>{
                if (preview?.date === item.date) closePreview();
                else void openPreview(item.date,event.currentTarget);
              }}>
              <Eye size={15}/>{previewing===item.date?"Opening…":"Preview backup"}
            </button>
            <button type="button" className="btn secondary small"
              aria-label={`Download snapshot for ${displayDate(item.date)} UTC`}
              disabled={restoring||Boolean(downloading)}
              onClick={()=>void download(item.date)}>
              <Download size={15}/>
              {downloading===item.date?"Downloading…":"Download snapshot"}
            </button>
          </div>
        </div>)}
      </div>}
    {preview&&<section className="cloud-backups__preview" role="region"
      aria-label="Backup restore preview"
      onKeyDown={event => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          event.preventDefault();
          closePreview();
        }
      }}>
      <div className="cloud-backups__preview-head">
        <div>
          <h4 ref={previewHeading} tabIndex={-1}>Snapshot from {displayDate(preview.date)} (UTC)</h4>
        </div>
        <button type="button" className="btn ghost small"
          disabled={restoring} onClick={closePreview}>
          <X size={15}/> Close preview
        </button>
      </div>
      <div className="cloud-backups__comparison" aria-label="Snapshot comparison">
        {([
          ["SAT target",String(preview.data.target),String(data.target)],
          ["Score records",String(preview.data.tests.length),String(data.tests.length)],
          ["Practice records",String(preview.data.practices.length),String(data.practices.length)],
          ["Study tasks",String(preview.data.tasks.length),String(data.tasks.length)],
        ] as const).map(([label,snapshot,current])=>
          <div className="cloud-backups__compare-item" key={label}>
            <strong>{label}</strong>
            <span>Backup: <b>{snapshot}</b></span>
            <span>Current: <b>{current}</b></span>
          </div>
        )}
      </div>
      <p className="cloud-backups__warning" id="snapshot-warning" role="note">
        Restoring replaces your recorded scores, study tasks and preferences with the snapshot. Download your current JSON backup first to keep a copy of newer edits. Completed practice attempts and exam history stay in your account.
      </p>
      {blocked&&<p className="notice" role="status">
        {data.activeExam?"Finish your active SAT exam before restoring progress."
          : "Wait for saving to finish and resolve any recovery messages first."}
      </p>}
      <div className="cloud-backups__confirm">
        <label htmlFor="confirm-daily-restore">
          Type <strong>RESTORE</strong> to confirm replacement
        </label>
        <input id="confirm-daily-restore" aria-describedby="snapshot-warning" autoComplete="off"
          value={confirmation} onChange={event=>setConfirmation(event.target.value)}
          disabled={blocked} placeholder="RESTORE" maxLength={12}/>
        <button type="button" className="btn primary" onClick={()=>void applyRestore()}
          disabled={blocked||confirmation!=="RESTORE"}>
          <RotateCcw size={16}/>
          {restoring?"Restoring…":"Restore this backup"}
        </button>
      </div>
    </section>}
  </section>;
}
