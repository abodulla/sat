"use client";
import { AlertTriangle, CloudDownload, Download } from "lucide-react";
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
    <section className="cloud-recovery-banner" role="alert" aria-label="Saved work needs attention">
      <div className="cloud-recovery-symbol"><AlertTriangle size={22}/></div>
      <div className="cloud-recovery-body">
        <h2>Saving paused</h2>
        <p>{message}</p>
        <p className="cloud-recovery-note">
          Download your unsaved copy first. Loading the latest saved version
          replaces edits in this tab. SAT Studio checks any unfinished exam
          and keeps the resume link when possible. The download may contain
          a private exam resume token. Never share or upload this file.
        </p>
        <div className="cloud-recovery-actions">
          <button type="button" className="btn primary" onClick={()=>
            fileDownload("sat-studio-unsaved-recovery.json", JSON.stringify(data,null,2))
          }>
            <Download size={16}/> Download unsaved copy
          </button>
          <button type="button" className="btn secondary" disabled={busy} onClick={onReload}>
            <CloudDownload size={16}/> {busy ? "Loading…" : "Load latest saved version"}
          </button>
        </div>
      </div>
    </section>
  );
}
