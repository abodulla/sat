"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { fileDownload } from "@/lib/client/download";
import { safeWorkspaceBackupData } from "@/lib/domain/workspace-backups";
import { csvExport } from "@/lib/core";
import { CloudBackupPanel } from "../CloudBackupPanel";
import type { StudioViewProps } from "../useStudioController";

type Props = Pick<
  StudioViewProps,
  | "data"
  | "saving"
  | "profileBusy"
  | "restoreBusy"
  | "cloudConflict"
  | "cloudRecoveryBusy"
  | "cloudSaveError"
  | "loadBackup"
  | "restoreDailyBackup"
  | "examHistoryLoading"
  | "examHistoryError"
> & { accountId: string };

export function RecoverySettings({
  accountId,
  data,
  saving,
  profileBusy,
  restoreBusy,
  cloudConflict,
  cloudRecoveryBusy,
  cloudSaveError,
  loadBackup,
  restoreDailyBackup,
  examHistoryLoading,
  examHistoryError,
}: Props) {
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const readBlocked = examHistoryLoading || Boolean(examHistoryError);
  const writeBlocked =
    saving ||
    profileBusy ||
    restoreBusy ||
    cloudRecoveryBusy ||
    importing ||
    Boolean(cloudConflict || cloudSaveError);

  return (
    <details
      className="card student-profile-card student-recovery-settings"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary id="student-recovery">Data &amp; recovery</summary>
      {open && (
        <>
          <p className="muted">
            Keep downloads private. A JSON backup includes completed progress
            and excludes unfinished exam access.
          </p>
          <div className="student-recovery-settings__actions">
            <button
              className="btn secondary"
              type="button"
              disabled={readBlocked}
              onClick={() =>
                fileDownload(
                  "sat-studio-backup.json",
                  JSON.stringify(safeWorkspaceBackupData(data), null, 2),
                )
              }
            >
              <Download size={16} aria-hidden="true" /> Export JSON backup
            </button>
            <button
              className="btn secondary"
              type="button"
              onClick={() =>
                fileDownload(
                  "sat-studio-score-history.csv",
                  csvExport(data.tests),
                  "text/csv;charset=utf-8",
                )
              }
            >
              <Download size={16} aria-hidden="true" /> Export score history
            </button>
          </div>
          {readBlocked && (
            <p className="muted" role="status">
              JSON backups and restore options are available after exam history loads.
            </p>
          )}
          <label className="field">
            <span>Import a JSON backup</span>
            <input
              type="file"
              accept=".json,application/json"
              disabled={writeBlocked || readBlocked}
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                setImporting(true);
                try {
                  await loadBackup(file);
                } finally {
                  setImporting(false);
                }
              }}
            />
          </label>
          <p className="muted">
            Importing can replace newer study records. Download a copy of your
            current work first.
          </p>
          <CloudBackupPanel
            accountId={accountId}
            data={data}
            onRestore={restoreDailyBackup}
            restoring={restoreBusy}
            restoreBlocked={writeBlocked || readBlocked}
          />
        </>
      )}
    </details>
  );
}
