"use client";
import { type Mode } from "@/features/studio/model";
import { ApiError, request as req } from "@/lib/client/api";
import { recoveryKey, recoveryPayload, readRecoveryPayload } from "@/lib/client/cloud-recovery";
import { createWriteQueue } from "@/lib/client/write-queue";
import type { Data } from "@/lib/core";
import { demoData, emptyData, parseImport, validTarget } from "@/lib/core";
import { mergeRestoredWorkspaceKeepingActiveExam } from "@/lib/domain/workspace-backups";
import type { AccountRole, ExamTrack } from "@/lib/roles";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
type Dependencies = {
  showToast: (message: string, error?: boolean) => void;
  onDashboard: (role: AccountRole | null, exam: ExamTrack | null) => void;
  onLogout: () => void;
};
/** Owns account lifecycle and local/cloud workspace persistence. */
export function useWorkspace({
  showToast,
  onDashboard,
  onLogout,
}: Dependencies) {
  const [mode, setMode] = useState<Mode>("loading");
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [accountRole, setAccountRole] = useState<AccountRole | null>(null);
  const [accountName, setAccountName] = useState("");
  const [preferredExam, setPreferredExam] = useState<ExamTrack | null>(null);
  const [examChoiceBusy, setExamChoiceBusy] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authInput, setAuthInput] = useState<{
    name: string;
    email: string;
    password: string;
    role: AccountRole;
    instructorCode: string;
    preferredExam: ExamTrack;
  }>({
    name: "",
    email: "",
    password: "",
    role: "student",
    instructorCode: "",
    preferredExam: "sat",
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<string | null>(null);
  const [cloudRecoveryBusy, setCloudRecoveryBusy] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileTarget, setProfileTarget] = useState("1500");
  const cloudSkip = useRef(true);
  const revisionRef = useRef<string | null>(null);
  const cloudAccountId = useRef<string | null>(null);
  const cloudBlocked = useRef(false);
  const cloudWriteQueue = useRef<ReturnType<typeof createWriteQueue<Data>> | null>(null);
  const latestCloudData = useRef<Data | null>(null);
  latestCloudData.current = mode === "cloud" ? data : null;
  if (!cloudWriteQueue.current) {
    cloudWriteQueue.current = createWriteQueue<Data>(async (snapshot) => {
      // A conflict pauses the queue: never retry a stale revision blindly.
      if (cloudBlocked.current)
        throw new ApiError("Cloud changes must be reconciled before saving.", 409);
      const expectedRevision = revisionRef.current;
      if (!expectedRevision)
        throw new Error("Cloud revision is missing. Export your work and reload safely.");
      try {
        const result = await req<{revision: string}>("/api/workspace", "PUT", {
          data: snapshot, expectedRevision,
        });
        revisionRef.current = result.revision;
        setCloudSaveError(null);
        if (latestCloudData.current === snapshot && cloudAccountId.current) {
          try { localStorage.removeItem(recoveryKey(cloudAccountId.current)); } catch {}
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          cloudBlocked.current = true;
          setCloudSaveError(null);
          setCloudConflict("Your cloud workspace changed in another tab or device. Your unsaved changes are still here. Download a copy before loading the latest cloud version.");
        }
        throw error;
      }
    });
  }

  function hydrateCloudAccount(userId: string, serverData: Data, revision: string | undefined) {
    cloudAccountId.current = userId;
    revisionRef.current = revision ?? null;
    cloudSkip.current = true;
    cloudBlocked.current = false;
    setCloudConflict(null);
    setCloudSaveError(null);
    setSaving(false);
    let candidate: Data | null = null;
    try {
      const key = recoveryKey(userId);
      const raw = localStorage.getItem(key);
      candidate = readRecoveryPayload(raw);
      if (raw && !candidate) localStorage.removeItem(key);
      if (candidate && JSON.stringify(candidate) === JSON.stringify(serverData)) {
        localStorage.removeItem(key);
        candidate = null;
      }
    } catch {
      // Restricted browser storage should not prevent sign-in.
    }
    if (candidate) {
      cloudBlocked.current = true;
      setCloudConflict("An unsaved workspace copy was recovered from this browser. Download it before loading the latest cloud version.");
    }
    const selected = candidate ?? serverData;
    setData(selected);
    setMode("cloud");
    setProfileName(selected.name);
    setProfileTarget(String(selected.target));
  }

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const result = await req<{
          user: { id: string; name: string; role: AccountRole; preferredExam?: ExamTrack | null } | null;
          data?: Data;
          cloudEnabled?: boolean;
          revision?: string;
        }>("/api/auth/me");
        if (!live) return;
        if (result.user && result.data) {
          setCloudEnabled(true);
          setAccountRole(result.user.role);
      setAccountName(result.user.name);
          setAccountName(result.user.name);
          setPreferredExam(result.user.preferredExam ?? null);
          hydrateCloudAccount(result.user.id, result.data, result.revision);
          onDashboard(result.user.role, result.user.preferredExam ?? null);
          return;
        }
        setCloudEnabled(Boolean(result.cloudEnabled));
      } catch {
        /* Still permit offline guest mode. */
      }
      if (!live) return;
      try {
        const savedMode = localStorage.getItem("sat-studio-mode-v2");
        if (savedMode === "demo" || savedMode === "local") {
          const key =
            savedMode === "demo" ? "sat-studio-demo-v2" : "sat-studio-local-v2";
          const stored = localStorage.getItem(key);
          const loaded = stored
            ? parseImport(JSON.parse(stored))
            : savedMode === "demo"
              ? demoData()
              : emptyData();
          setData(loaded);
          setMode(savedMode);
          setProfileName(loaded.name);
          setProfileTarget(String(loaded.target));
          return;
        }
      } catch {
        /* Corrupt cache should not lock out the visitor. */
      }
      setMode("auth");
    })();
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!data || !["local", "demo"].includes(mode)) return;
    localStorage.setItem("sat-studio-mode-v2", mode);
    localStorage.setItem(
      mode === "demo" ? "sat-studio-demo-v2" : "sat-studio-local-v2",
      JSON.stringify(data),
    );
  }, [mode, data]);
  useEffect(() => {
    if (mode !== "cloud" || !data) return;
    if (cloudSkip.current) {
      cloudSkip.current = false;
      return;
    }
    if (cloudAccountId.current) {
      try {
        // Keep a recovery copy until the matching snapshot is confirmed by the server.
        localStorage.setItem(recoveryKey(cloudAccountId.current), recoveryPayload(data));
      } catch {
        showToast("Browser recovery storage is unavailable. Export a JSON backup.", true);
      }
    }
    if (cloudBlocked.current) {
      setSaving(false);
      return;
    }
    setSaving(true);
    const timer = setTimeout(() => {
      cloudWriteQueue.current!
        .enqueue(data)
        .then(() => {
          if (latestCloudData.current === data) setSaving(false);
        })
        .catch((e: Error) => {
          if (latestCloudData.current === data) setSaving(false);
          if (e instanceof ApiError && e.status === 409) {
            // Persistent recovery banner replaces repeated disappearing error toasts.
            return;
          }
          setCloudSaveError("Your SAT progress has not been confirmed by cloud storage. Check your connection and retry syncing. Export a backup if the problem continues.");
          showToast(`Cloud save failed: ${e.message}`, true);
        });
    }, 650);
    return () => {
      clearTimeout(timer);
    };
  }, [data, mode, showToast]);
  // Warn before closing the tab if there is a cloud update still pending.
  useEffect(() => {
    if (mode !== "cloud" || (!saving && !cloudConflict)) return;
    const warnOnExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, [mode, saving, cloudConflict]);
  function changeData(update: (previous: Data) => Data) {
    setData((prev) => (prev ? update(prev) : prev));
  }
  const initLocal = (kind: "local" | "demo") => {
    const fresh = kind === "demo" ? demoData() : emptyData();
    revisionRef.current = null;
    cloudAccountId.current = null;
    cloudBlocked.current = false;
    setCloudConflict(null);
    setCloudSaveError(null);
    setData(fresh);
    setMode(kind);
    setAccountRole(null);
    setAccountName("");
    setPreferredExam(null);
    onDashboard(null, null);
    setProfileName(fresh.name);
    setProfileTarget(String(fresh.target));
    showToast(
      kind === "demo"
        ? "Sample dashboard ready. Scores are fictional."
        : "Your private workspace is ready. Data saves in this browser.",
    );
  };
  const signin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const result = await req<{
        user: { id: string; name: string; role: AccountRole; preferredExam?: ExamTrack | null };
        data: Data;
        revision?: string;
      }>(`/api/auth/${authMode}`, "POST", authInput);
      setAccountRole(result.user.role);
      setPreferredExam(result.user.preferredExam ?? null);
      hydrateCloudAccount(result.user.id, result.data, result.revision);
      onDashboard(result.user.role, result.user.preferredExam ?? null);
      localStorage.removeItem("sat-studio-mode-v2");
      showToast(authMode === "register" ? "Account created!" : "Welcome back!");
    } catch (e) {
      showToast((e as Error).message, true);
    } finally {
      setAuthBusy(false);
    }
  };
  /** A primary exam controls the landing workspace, not account permissions. */
  const saveExamPreference = async (exam: ExamTrack): Promise<boolean> => {
    if (mode !== "cloud" || accountRole !== "student") return false;
    setExamChoiceBusy(true);
    try {
      const result = await req<{user: {preferredExam: ExamTrack | null}}>(
        "/api/auth/track", "POST", {preferredExam: exam},
      );
      if (result.user.preferredExam !== exam)
        throw new Error("The saved exam track did not match your selection.");
      setPreferredExam(exam);
      return true;
    } catch (error) {
      showToast((error as Error).message, true);
      return false;
    } finally {
      setExamChoiceBusy(false);
    }
  };
  const completeOnboarding = async (exam: ExamTrack) => {
    if (await saveExamPreference(exam)) {
      onDashboard("student", exam);
      showToast("Your " + ("SAT") + " workspace is ready.");
    }
  };
  const logout = async () => {
    if (mode === "cloud") {
      if (cloudBlocked.current) {
        showToast("Cloud changes need attention. Download your local copy, then load the cloud version before signing out.", true);
        return;
      }
      try {
        // Persist the latest state, even when the 650 ms debounce has not fired.
        // The queue also waits for any older request to complete first.
        if (data) await cloudWriteQueue.current!.enqueue(data);
        await req("/api/auth/logout", "POST", {});
      } catch (e) {
        showToast(`Could not safely sign out: ${(e as Error).message}`, true);
        return;
      }
    } else localStorage.removeItem("sat-studio-mode-v2");
    setMode("auth");
    revisionRef.current = null;
    cloudAccountId.current = null;
    cloudBlocked.current = false;
    setCloudConflict(null);
    setCloudSaveError(null);
    setData(null);
    setAccountRole(null);
    setAccountName("");
    setPreferredExam(null);
    setAuthMode("login");
    setAuthInput({
      name: "",
      email: "",
      password: "",
      role: "student",
      instructorCode: "",
      preferredExam: "sat",
    });
    onLogout();
    showToast("You have signed out.");
  };
  const recoverLatestCloud = async () => {
    if (!cloudConflict || cloudRecoveryBusy || mode !== "cloud") return;
    if (!confirm("This will replace the on-screen unsaved version with the latest cloud data. Download a JSON backup first if you need those edits. Continue?")) return;
    setCloudRecoveryBusy(true);
    try {
      // Wait for any older in-flight writes before unpausing the queue.
      await cloudWriteQueue.current!.idle();
      const result = await req<{data: Data; revision: string}>("/api/workspace");
      if (!result.revision || !result.data)
        throw new Error("The latest cloud workspace could not be verified.");
      let restored = result.data;
      let confirmedRevision = result.revision;
      // A cloud conflict can involve an unfinished exam capability that
      // exists only in the protected browser copy. Unlike a stale score or
      // plan, an active server session is independently verifiable.
      const localExam = data?.activeExam;
      if (localExam && !restored.activeExam &&
          /^[a-zA-Z0-9-]{10,100}$/.test(localExam.id)) {
        const response = await fetch("/api/exams/"+encodeURIComponent(localExam.id),{
          headers:{
            "X-SAT-Request":"1",
            "X-Exam-Token":localExam.accessToken,
          },
          cache:"no-store",
          signal:AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const verified = await response.json() as {
            id:string;moduleIndex:number;result?:unknown;
            module?:{answers:Record<string,number|string>}|null;
          };
          if(verified.id===localExam.id && !verified.result){
            // Restore only the verified session pointer and server-confirmed
            // answers. All other progress comes from the latest cloud copy.
            restored={...restored,activeExam:{
              ...localExam,
              moduleIndex:verified.moduleIndex,
              answers:verified.module?.answers??{},
            }};
            const saved=await req<{revision:string}>("/api/workspace","PUT",{
              data:restored,expectedRevision:result.revision,
            });
            confirmedRevision=saved.revision;
          }
        }else if(response.status>=500){
          // Do not discard a recoverable browser exam if verification is
          // temporarily unavailable; keep the conflict and offer retry.
          throw Error("Could not verify your active SAT exam. Retry cloud recovery after the exam service responds.");
        }
      }
      if (cloudAccountId.current) {
        try { localStorage.removeItem(recoveryKey(cloudAccountId.current)); } catch {}
      }
      cloudSkip.current = true;
      revisionRef.current = confirmedRevision;
      cloudBlocked.current = false;
      setData(restored);
      setProfileName(restored.name);
      setProfileTarget(String(restored.target));
      setCloudConflict(null);
      setCloudSaveError(null);
      setSaving(false);
      showToast(restored !== result.data
        ? "Latest cloud workspace loaded. Your verified unfinished SAT exam was preserved."
        : "Latest cloud workspace loaded. Saving is available again.");
    } catch (error) {
      showToast(`Cloud reload failed: ${(error as Error).message}`, true);
    } finally {
      setCloudRecoveryBusy(false);
    }
  };
  const retryCloudSave=async()=>{
    if(mode!=="cloud" || !latestCloudData.current || cloudBlocked.current || saving)
      return;
    const snapshot=latestCloudData.current;
    setSaving(true);
    try {
      // Reuse the serial queue: the server's revision check also protects
      // against writes from other devices while this browser was offline.
      await cloudWriteQueue.current!.enqueue(snapshot);
      if(latestCloudData.current===snapshot){
        setSaving(false);
        showToast("SAT progress synced to the cloud.");
      }
    }catch(e){
      if(e instanceof ApiError && e.status===409){
        setSaving(false);
        return; // Conflict banner has the explicit recovery options.
      }
      setCloudSaveError("Cloud save failed again. Your edits remain in this browser. Check your connection or export a backup.");
      setSaving(false);
      showToast(`Cloud retry failed: ${(e as Error).message}`,true);
    }
  };
  const updateProfile = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = profileName.trim(),
      target = Number(profileTarget);
    if (name.length < 2 || name.length > 60) {
      showToast("Your name must have 2–60 characters.", true);
      return;
    }
    if (!validTarget(target)) {
      showToast("Target must be 400–1600 in 10-point increments.", true);
      return;
    }
    changeData((d) => ({ ...d, name, target }));
    showToast(mode === "cloud"
      ? "Profile updated locally. Cloud sync will confirm when saving finishes."
      : "Profile and target saved.");
  };
  const loadBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (mode === "cloud" && cloudBlocked.current)
        throw Error("Resolve your cloud sync conflict before importing another backup. Export your unsaved copy first.");
      if (file.size > 2 * 1024 * 1024)
        throw Error("Backup is too large (max 2 MiB).");
      const imported = parseImport(JSON.parse(await file.text()));
      if (!confirm(
        "Replace your saved progress with this backup? This keeps any current unfinished SAT exam, but may replace newer scores and study tasks. Download your current JSON backup first if needed.",
      )) return;
      const restored = mode === "cloud"
        ? mergeRestoredWorkspaceKeepingActiveExam(imported,data)
        : imported;
      setData(restored);
      setProfileName(restored.name);
      setProfileTarget(String(restored.target));
      showToast(mode === "cloud"
        ? "Backup loaded in this browser. Cloud sync is pending—wait for Cloud synced before leaving."
        : "Backup restored successfully.");
    } catch (e) {
      showToast((e as Error).message, true);
    }
  };
  return {
    mode,
    cloudEnabled,
    accountRole,
    accountName,
    preferredExam,
    examChoiceBusy,
    saveExamPreference,
    completeOnboarding,
    data,
    setData,
    authMode,
    setAuthMode,
    authInput,
    setAuthInput,
    authBusy,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    changeData,
    initLocal,
    signin,
    logout,
    updateProfile,
    loadBackup,
  };
}
