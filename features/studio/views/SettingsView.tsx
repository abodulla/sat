"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Camera, LogOut, MapPin, Save, Target } from "lucide-react";
import { SectionHeading } from "@/components/ui/StudioUI";
import { GoogleAccess } from "../onboarding/GoogleAccess";
import { RoleSettings } from "@/features/dashboard/RoleSettings";
import { RequestAccessPanel } from "@/features/access/RequestAccessPanel";
import { normalizeStudentProfile } from "@/lib/domain/account-profile";
import { ScoreGoal } from "../ScoreGoal";
import { AcademicProfileFields } from "../AcademicProfileFields";
import type { StudioViewProps } from "../useStudioController";
import { RecoverySettings } from "./RecoverySettings";
import { WorkspaceExperiencePicker } from "../WorkspaceExperiencePicker";

type SettingsProps = Pick<
  StudioViewProps,
  | "accountSetup" | "googleEnabled" | "googleLinked" | "emailVerified"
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
  | "restoreBusy"
  | "loadBackup"
  | "restoreDailyBackup"
  | "saving"
  | "cloudRecoveryBusy"
  | "examHistoryLoading"
  | "examHistoryError"
  | "cloudConflict"
  | "cloudSaveError"
  | "accountId"
  | "storageProvider"
  | "accountRole"
  | "accountName"
  | "logout"
  | "workspaceExperience"
  | "workspaceExperienceBusy"
  | "workspaceExperienceError"
  | "setWorkspaceExperience"
> & { appearanceSettings?: ReactNode };

export function SettingsView(props: SettingsProps) {
  const google = props.googleEnabled && props.emailVerified && props.accountId ?
    <GoogleAccess accountId={props.accountId} linked={props.googleLinked}
      disabled={Boolean(props.saving || props.cloudConflict || props.cloudSaveError || props.profileBusy)}/> : null;
  const setup=props.accountSetup;
  return <><ProfileSettings {...props}/>
    {(setup?.organization || setup?.specialty) && <section className="card">
      <h3>{setup.role==="center"?"Center profile":"Teaching profile"}</h3>
      {setup.organization&&<p>{setup.organization}</p>}
      {setup.specialty&&<p>Teaching focus · {setup.specialty}</p>}
    </section>}
    {google}</>;
}
function ProfileSettings(props: SettingsProps) {
  const { mode, accountRole } = props;
  if (mode === "cloud" && accountRole && accountRole !== "student") {
    return (
      <RoleSettings
        accountRole={accountRole}
        accountId={props.accountId}
        accountName={props.accountName}
        onLogout={props.logout}
        profileName={props.profileName}
        onProfileName={props.setProfileName}
        onSaveProfile={props.updateProfile}
        profileBusy={props.profileBusy}
        profileError={props.profileError}
        profileConflict={props.profileConflict}
        onRefreshProfile={props.refreshProfile}
      />
    );
  }
  return <StudentSettings key={props.accountId} {...props} recoverySettings={
    mode === "cloud" && accountRole === "student" && props.accountId
      ? <RecoverySettings {...props} accountId={props.accountId} /> : undefined
  } />;
}

async function readProfilePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 8 * 1024 * 1024
  ) {
    throw new Error("Choose a JPG, PNG, or WebP image up to 8 MB.");
  }
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 192;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser couldn't prepare the image.");
    const side = Math.min(image.width, image.height);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const photo = canvas.toDataURL("image/jpeg", 0.8);
    if (!normalizeStudentProfile({ photo }).studentProfile?.photo) {
      throw new Error("Choose a smaller or less detailed image.");
    }
    return photo;
  } finally {
    image.close();
  }
}

function StudentSettings({
  storageProvider,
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
  restoreBusy,
  cloudConflict,
  cloudSaveError,
  accountRole,
  logout,
  workspaceExperience,
  workspaceExperienceBusy,
  workspaceExperienceError,
  setWorkspaceExperience,
  appearanceSettings,
  recoverySettings,
}: SettingsProps & { recoverySettings?: ReactNode }) {
  const { location, photo, graduationYear, satExperience } = data.studentProfile ?? {};
  const [profileDraft, setProfileDraft] = useState({ location, photo, graduationYear, satExperience });
  useEffect(() => {
    setProfileDraft({ location, photo, graduationYear, satExperience });
  }, [location, photo, graduationYear, satExperience]);
  const [workspaceDraft, setWorkspaceDraft] = useState(workspaceExperience);
  useEffect(() => {
    setWorkspaceDraft(workspaceExperience);
  }, [workspaceExperience]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const name = profileName.trim() || data.name;
  const disabled = profileBusy || photoBusy || restoreBusy;

  return (
    <div className="student-settings">
      <SectionHeading title="Profile & Settings" />
      {appearanceSettings && (
        <nav className="settings-index" aria-label="Jump to settings">
          {[
            ["profile-goal", "Academic profile"],
            ["student-workspace-setting", "Workspace"],
            ["appearance-heading", "Appearance"],
            ["student-recovery", "Data recovery"],
          ].map(([id, label]) => (
            <button key={id} type="button" onClick={() => {
              const target = document.getElementById(id);
              target?.focus({preventScroll:true});
              target?.scrollIntoView({block:"start"});
            }}>{label}</button>
          ))}
        </nav>
      )}
      <form
        id="student-profile-form"
        className="student-settings-form"
        onSubmit={(event) =>
          void updateProfile(
            event,
            normalizeStudentProfile(profileDraft).studentProfile ?? {},
          )
        }
      >
        <section className="card student-profile-card">
          <h3>Personal information</h3>
          <div className="student-profile-photo-row">
            <div className="student-profile-photo" aria-hidden="true">
              {profileDraft.photo ? (
                <img
                  className="student-avatar-photo"
                  src={profileDraft.photo}
                  alt=""
                />
              ) : (
                name.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <strong>Profile photo</strong>
              <p className="muted">JPG, PNG, or WebP. Up to 8 MB.</p>
              <div className="student-profile-photo-actions">
                <label className="btn secondary small student-photo-upload">
                  <Camera size={15} aria-hidden="true" />{" "}
                  {photoBusy ? "Preparing photo…" : "Upload photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={disabled}
                    onChange={async (event) => {
                      const file = event.currentTarget.files?.[0];
                      event.currentTarget.value = "";
                      if (!file) return;
                      setPhotoBusy(true);
                      setPhotoError("");
                      try {
                        const photo = await readProfilePhoto(file);
                        setProfileDraft((previous) => ({ ...previous, photo }));
                      } catch (error) {
                        setPhotoError(
                          error instanceof Error
                            ? error.message
                            : "Couldn't read the selected photo.",
                        );
                      } finally {
                        setPhotoBusy(false);
                      }
                    }}
                  />
                </label>
                {profileDraft.photo && (
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={disabled}
                    onClick={() => {
                      setPhotoError("");
                      setProfileDraft((previous) => ({
                        ...previous,
                        photo: undefined,
                      }));
                    }}
                  >
                    Remove photo
                  </button>
                )}
              </div>
            </div>
          </div>
          {photoError && (
            <p className="notice" role="alert">
              {photoError}
            </p>
          )}
          <div className="student-profile-fields">
            <label className="field">
              <span>Display name</span>
              <input
                id="profile-name"
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                minLength={2}
                maxLength={60}
                required
                autoComplete="name"
                disabled={disabled}
              />
            </label>
            <label className="field">
              <span>
                <MapPin size={14} aria-hidden="true" /> Location (optional)
              </span>
              <input
                value={profileDraft.location ?? ""}
                placeholder="City, country"
                maxLength={100}
                disabled={disabled}
                onChange={(event) =>
                  setProfileDraft({
                    ...profileDraft,
                    location: event.target.value,
                  })
                }
              />
            </label>
          </div>
        </section>
        <section className="card student-profile-card student-profile-goal">
          <div className="student-profile-icon">
            <Target size={22} aria-hidden="true" />
          </div>
          <h3 id="profile-goal" tabIndex={-1}>SAT goal</h3>
          <AcademicProfileFields
            value={profileDraft}
            onChange={(academic) => setProfileDraft((previous) => ({
              ...previous,
              graduationYear: academic.graduationYear,
              satExperience: academic.satExperience,
            }))}
            idPrefix="profile"
            disabled={disabled}
          />
          <label className="field">
            <span>Target SAT score</span>
            <input
              id="profile-target"
              type="number"
              min={400}
              max={1600}
              step={10}
              required
              value={profileTarget}
              disabled={disabled}
              onChange={(event) => setProfileTarget(event.target.value)}
            />
          </label>
          <ScoreGoal target={profileTarget} />
        </section>
        <div className="student-profile-footer">
          {profileError && (
            <p className="notice" role="alert">
              {profileError}
            </p>
          )}
          {profileConflict && (
            <button
              type="button"
              className="btn secondary"
              disabled={disabled}
              onClick={() => void refreshProfile()}
            >
              Load current name
            </button>
          )}
          <button
            type="submit"
            className="btn primary"
            disabled={
              disabled ||
              profileConflict ||
              restoreBusy ||
              Boolean(cloudConflict || cloudSaveError)
            }
          >
            <Save size={16} />{" "}
            {profileBusy ? "Saving profile…" : "Save profile"}
          </button>
        </div>
      </form>
      {mode === "cloud" && accountRole === "student" && (
        <>
          <section className="card student-profile-card" aria-labelledby="student-workspace-setting">
            <h3 id="student-workspace-setting" tabIndex={-1}>Student workspace</h3>
            <p className="muted" role="status">
              {workspaceExperience === "dynamic" ? "Dynamic Workspace" : "AI Workspace"} is active.
            </p>
            <WorkspaceExperiencePicker
              value={workspaceDraft}
              onChange={setWorkspaceDraft}
              disabled={workspaceExperienceBusy}
            />
            {workspaceExperienceError && <p className="notice" role="alert">{workspaceExperienceError}</p>}
            <div>
              <button
                type="button"
                className="btn primary"
                disabled={workspaceExperienceBusy || workspaceDraft === workspaceExperience}
                onClick={() => void setWorkspaceExperience(workspaceDraft)}
              >
                {workspaceExperienceBusy ? "Saving workspace…" : "Apply workspace design"}
              </button>
            </div>
          </section>
          {appearanceSettings}
          {recoverySettings}
          <RequestAccessPanel />
        </>
      )}
      <section className="card student-settings-account">
        <div>
          <h3>Account</h3>
          <p className="muted">
            {mode === "cloud"
              ? storageProvider === "local-file-dev" ? "Your account is saved on this development computer." : "Your account uses cloud storage."
              : "Workspace unavailable."}
          </p>
        </div>
        <button
          type="button"
          className="btn secondary"
          disabled={profileBusy}
          onClick={logout}
        >
          <LogOut size={16} /> Sign out
        </button>
      </section>
    </div>
  );
}
