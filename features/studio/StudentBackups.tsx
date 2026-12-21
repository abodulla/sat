"use client";

import { ChevronDown, Download, ShieldCheck, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { csvExport } from "@/lib/core";
import { fileDownload } from "@/lib/client/download";
import { safeWorkspaceBackupData } from "@/lib/domain/workspace-backups";
import { CloudBackupPanel } from "./CloudBackupPanel";
import type { StudioViewProps } from "./useStudioController";

export type BackupProps = Pick<
  StudioViewProps,
  | "accountId"
  | "data"
  | "examHistoryError"
  | "examHistoryLoading"
  | "loadBackup"
  | "restoreDailyBackup"
  | "restoreBusy"
  | "saving"
  | "cloudSaveError"
  | "cloudConflict"
  | "profileBusy"
>;

export function StudentBackups(props: BackupProps) {
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const { data, accountId, restoreBusy, examHistoryError, examHistoryLoading } =
    props;
  const blocked = Boolean(
    props.profileBusy ||
    props.saving ||
    props.cloudConflict ||
    props.cloudSaveError,
  );
  const incomplete = examHistoryLoading || Boolean(examHistoryError);
  if (!accountId) return null;
  return (
    <section className="card student-backups">
      <button
        type="button"
        className="student-backups__toggle"
        aria-expanded={open}
        aria-controls="backup-options"
        onClick={() => setOpen(!open)}
      >
        <ShieldCheck size={20} aria-hidden="true" />
        Backups &amp; recovery
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div id="backup-options" hidden={!open}>
        {open && (
          <>
            <p className="muted">
              Keep downloads private. Your JSON backup includes study notes and
              completed exam history. It excludes unfinished exam access tokens.
              Importing a backup can replace newer progress.
            </p>
            <div className="student-backups__actions">
              <button
                type="button"
                className="btn secondary"
                disabled={incomplete || restoreBusy}
                onClick={() =>
                  fileDownload(
                    "sat-studio-backup.json",
                    JSON.stringify(safeWorkspaceBackupData(data), null, 2),
                  )
                }
              >
                <Download size={16} /> Export JSON backup
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() =>
                  fileDownload(
                    "sat-studio-score-history.csv",
                    csvExport(data.tests),
                    "text/csv;charset=utf-8",
                  )
                }
              >
                <Download size={16} /> Export score history (CSV)
              </button>
              <button
                type="button"
                className="btn ghost"
                disabled={blocked || restoreBusy || incomplete}
                onClick={() => picker.current?.click()}
              >
                <Upload size={16} /> Restore from JSON
              </button>
              <input
                ref={picker}
                type="file"
                accept=".json,application/json"
                hidden
                disabled={blocked || restoreBusy || incomplete}
                onChange={(event) => {
                  void props.loadBackup(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </div>
            {incomplete && (
              <p role="status">
                JSON tools will be available when exam history finishes loading.
                If it fails, retry at the top of this page.
              </p>
            )}
            <CloudBackupPanel
              accountId={accountId}
              data={data}
              onRestore={props.restoreDailyBackup}
              restoring={restoreBusy}
              restoreBlocked={blocked || incomplete}
            />
          </>
        )}
      </div>
    </section>
  );
}
