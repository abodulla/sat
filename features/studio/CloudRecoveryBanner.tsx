"use client";
import { AlertTriangle, CloudDownload, Download, ShieldCheck } from "lucide-react";
import { fileDownload } from "@/lib/client/download";
import type { Data } from "@/lib/core";

export function CloudRecoveryBanner({
  data,
  message,
  busy,
  onReload,
}:{
  data: Data;
  message: string;
  busy: boolean;
  onReload: () => void;
}) {
  return (
    <section className="cloud-recovery-banner" role="alert" aria-label="Cloud save requires attention">
      <div className="cloud-recovery-symbol"><AlertTriangle size={22}/></div>
      <div className="cloud-recovery-body">
        <h2>Cloud sync paused — your work is protected</h2>
        <p>{message}</p>
        <p className="cloud-recovery-note">
          Changes in this tab will not overwrite the cloud version until you resolve this.
          Export your unsaved work before loading the latest cloud copy.
          If this browser has an unfinished SAT exam, SAT Studio will first
          verify its session with the exam server and preserve the resume
          link when possible. The emergency unsaved-copy download may contain
          an active exam resume token: keep it private and do not upload it
          to GitHub, shared drives, or public chat.
        </p>
        <div className="cloud-recovery-actions">
          <button type="button" className="btn primary" onClick={()=>
            fileDownload("sat-studio-unsaved-recovery.json", JSON.stringify(data,null,2))
          }>
            <Download size={16}/> Download unsaved copy
          </button>
          <button type="button" className="btn secondary" disabled={busy} onClick={onReload}>
            <CloudDownload size={16}/> {busy ? "Loading…" : "Load latest cloud version"}
          </button>
        </div>
        <div className="cloud-recovery-assurance"><ShieldCheck size={15}/> Nothing has been forced over newer cloud data.</div>
      </div>
    </section>
  );
}
