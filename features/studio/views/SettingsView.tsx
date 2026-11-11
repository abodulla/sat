"use client";
import { SectionHeading } from "@/components/ui/StudioUI";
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
  ShieldCheck,
  Upload,
} from "lucide-react";

import type { StudioViewProps } from "../useStudioController";
export function SettingsView({
  updateProfile,
  profileName,
  setProfileName,
  profileTarget,
  setProfileTarget,
  data,
  mode,
  loadBackup,
  accountRole,
  upgradeInstructor,
  instructorInvite,
  setInstructorInvite,
  instructorUpgradeBusy,
  logout,
}: Pick<
  StudioViewProps,
  | "updateProfile"
  | "profileName"
  | "setProfileName"
  | "profileTarget"
  | "setProfileTarget"
  | "data"
  | "mode"
  | "loadBackup"
  | "accountRole"
  | "upgradeInstructor"
  | "instructorInvite"
  | "setInstructorInvite"
  | "instructorUpgradeBusy"
  | "logout"
>) {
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
              />
              <p className="hint">Current target: {data.target} out of 1600.</p>
            </div>
            <button
              className="btn primary"
              style={{ marginTop: 18 }}
              type="submit"
            >
              <Save size={16} /> Save profile
            </button>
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
      {mode === "cloud" && accountRole !== "admin" && <CloudBackupPanel />}
      {mode === "cloud" && accountRole === "student" && (
        <section className="card" style={{ marginTop: 18 }}>
          <div className="card-title">
            <h3>Activate instructor access</h3>
            <span className="tag">INVITATION REQUIRED</span>
          </div>
          <p className="muted">
            Students can join classrooms and submit quizzes. To create classes
            and publish assignments, request an instructor invitation from the
            administrator. Your scores stay saved if you switch roles. The
            instructor invitation is different from the shorter classroom join
            code your teacher gives students. Paste the invitation exactly as
            provided; spaces and dashes are ignored.
          </p>
          <form onSubmit={upgradeInstructor} style={{ marginTop: 16 }}>
            <div className="field">
              <label htmlFor="instructor-upgrade">
                Instructor invitation code
              </label>
              <input
                id="instructor-upgrade"
                type="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete="off"
                placeholder="Administrator-provided code"
                value={instructorInvite}
                onChange={(e) => setInstructorInvite(e.target.value)}
              />
            </div>
            <button
              className="btn secondary"
              style={{ marginTop: 14 }}
              disabled={instructorUpgradeBusy}
              type="submit"
            >
              <ShieldCheck size={16} />{" "}
              {instructorUpgradeBusy
                ? "Activating…"
                : "Activate instructor account"}
            </button>
          </form>
        </section>
      )}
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
          <button className="btn ghost" onClick={logout}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </section>
    </>
  );
}
