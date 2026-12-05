"use client";
import { SectionHeading } from "@/components/ui/StudioUI";
import { RoleSettings } from "@/features/dashboard/RoleSettings";
import {RequestAccessPanel} from "@/features/access/RequestAccessPanel";
import { fileDownload } from "@/lib/client/download";
import { safeWorkspaceBackupData } from "@/lib/domain/workspace-backups";
import { CloudBackupPanel } from "../CloudBackupPanel";
import { csvExport } from "@/lib/core";
import {
  Cloud,
  Download,
  HardDrive,
  LogOut,
  Save,
  Upload,
} from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function SettingsView({
  updateProfile,
  profileName,
  setProfileName,
  profileTarget,
  setProfileTarget,
  profileBusy,
  profileError,
  profileConflict,
  refreshProfile,
  data,
  mode,
  loadBackup,
  restoreDailyBackup,
  restoreBusy,
  saving,
  cloudConflict,
  cloudSaveError,
  examHistoryLoading,
  examHistoryError,
  accountRole,
  accountName,
  logout,
}: Pick<
  StudioViewProps,
  | "updateProfile"
  | "profileName"
  | "setProfileName"
  | "profileTarget"
  | "setProfileTarget"
  | "profileBusy"
  | "profileError"
  | "profileConflict"
  | "refreshProfile"
  | "data"
  | "mode"
  | "loadBackup"
  | "restoreDailyBackup"
  | "restoreBusy"
  | "saving"
  | "cloudConflict"
  | "cloudSaveError"
  | "examHistoryLoading"
  | "examHistoryError"
  | "accountRole"
  | "accountName"
  | "logout"
>) {
  if(mode==="cloud"&&(accountRole==="admin"||accountRole==="instructor"||
      accountRole==="parent"||accountRole==="center"))
    return <RoleSettings accountRole={accountRole} accountName={accountName} onLogout={logout}
      profileName={profileName} onProfileName={setProfileName} onSaveProfile={updateProfile}
      profileBusy={profileBusy} profileError={profileError} profileConflict={profileConflict}
      onRefreshProfile={refreshProfile}/>;
  return (
    <>
      <SectionHeading
        title="Your workspace settings"
        description="Change your SAT target, manage saved results, and back up your work."
      />
      <div className="grid two-col">
        <section className="card setting-panel">
          <div className="card-title">
            <h3>Profile & SAT goal</h3>
            <span className="tag">YOUR WORKSPACE</span>
          </div>
          <form onSubmit={updateProfile}>
            <div className="field">
              <label htmlFor="profile-name">Your name</label>
              <input
                id="profile-name"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                minLength={2}
                maxLength={60}
                required
                autoComplete="name"
                disabled={profileBusy}
              />
            </div>
            <div className="field" style={{ marginTop: 16 }}>
              <label htmlFor="profile-target">Your target SAT score</label>
              <input
                id="profile-target"
                type="number"
                min={400}
                max={1600}
                step={10}
                value={profileTarget}
                onChange={(e) => setProfileTarget(e.target.value)}
                disabled={profileBusy}
                required
              />
              <p className="hint">Current target: {data.target} out of 1600.</p>
            </div>
            {profileError && <p className="notice" role="alert">{profileError}</p>}
            {profileConflict && <p className="muted">Load your current account name before saving again. Your target score draft is preserved.</p>}
            <button
              className="btn primary"
              style={{ marginTop: 18 }}
              type="submit"
              disabled={profileBusy || profileConflict || restoreBusy || Boolean(cloudConflict) || Boolean(cloudSaveError)}
            >
              <Save size={16} /> {profileBusy ? "Saving profile…" : "Save profile"}
            </button>
            {mode === "cloud" && <button type="button" className="btn ghost" style={{marginTop:18,marginLeft:8}}
              disabled={profileBusy} onClick={()=>void refreshProfile()}>Load current name</button>}
            {mode === "cloud" && <p className="hint">Your account name is saved to your authenticated profile. Your SAT goal and study data use the workspace sync status above.</p>}
          </form>
          <div className="hr" />
          <div className="settings-row">
            <div>
              <strong>Storage mode</strong>
              <p>
                {mode === "cloud"
                  ? "Cloud-synced using your account"
                  : mode === "demo"
                    ? "Fictional demonstration dataset"
                    : "Private to this device and browser"}
              </p>
            </div>
            {mode === "cloud" ? (
              <Cloud color="var(--lime)" />
            ) : (
              <HardDrive color="var(--lime)" />
            )}
          </div>
        </section>
        <section className="card">
          <div className="card-title">
            <h3>Export & import</h3>
          </div>
          <p className="muted">
            Download your completed SAT progress for safekeeping. Standard JSON exports exclude unfinished exam access tokens so sharing a backup cannot grant access to an active exam.
          </p>
          <div className="cards-spaced" style={{ marginTop: 20 }}>
            <button
              className="btn secondary"
              disabled={examHistoryLoading || Boolean(examHistoryError)}
              onClick={() =>
                fileDownload(
                  "sat-studio-backup.json",
                  JSON.stringify(safeWorkspaceBackupData(data), null, 2),
                )
              }
            >
              <Download size={16} /> Export JSON backup
            </button>
            {(examHistoryLoading || examHistoryError) && <p className="muted" role="status">Your complete JSON backup will be available after saved exam history has loaded. Use the history retry control above if loading failed.</p>}
            <button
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
            <label className="btn ghost upload-label">
              <Upload size={16} /> Restore from JSON{" "}
              <input
                type="file"
                accept=".json,application/json"
                hidden
                disabled={profileBusy}
                onChange={(e) => {
                  void loadBackup(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <div className="hr" />
          <div className="notice">
            <strong>For your privacy:</strong> Do not include real passwords or
            private SAT reports in a public GitHub repository. JSON backups
            contain your progress and notes. Do not share unsaved recovery copies: those can include a temporary exam access token.
          </div>
        </section>
      </div>
      {mode === "cloud" && accountRole !== "admin" && (
        <CloudBackupPanel
          data={data}
          onRestore={restoreDailyBackup}
          restoring={restoreBusy}
          restoreBlocked={profileBusy || saving || Boolean(cloudConflict) || Boolean(cloudSaveError)}
        />
      )}
      {mode === "cloud" && accountRole === "student" && <RequestAccessPanel />}
      {mode === "cloud" && accountRole === "instructor" && (
        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-title">
            <h3>Classroom permissions</h3>
            <span className="tag lime">INSTRUCTOR</span>
          </div>
          <p className="muted">
            You can create classes, publish quizzes and assignments, and review
            submissions. Students can only join classes and complete their
            assigned work.
          </p>
        </section>
      )}
      <section className="card" style={{ marginTop: 18 }}>
        <div className="card-title">
          <h3>Workspace access</h3>
        </div>
        <div className="settings-row">
          <div>
            <strong>Leave this workspace</strong>
            <p>
              {mode === "cloud"
                ? "You can sign back into this cloud account."
                : "Your saved browser data stays available when you return."}
            </p>
          </div>
          <button className="btn ghost" disabled={profileBusy} onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </section>
    </>
  );
}
