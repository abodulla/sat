"use client";
import { useCommittedCallback } from "@/lib/client/useCommittedCallback";
import { type Mode } from "@/features/studio/model";
import { ApiError, request as req } from "@/lib/client/api";
import { recoveryStore, recoveryPayload, readRecoveryPayload } from "@/lib/client/cloud-recovery";
import { createWriteQueue } from "@/lib/client/write-queue";
import type { Data } from "@/lib/core";
import { parseImport, validTarget } from "@/lib/core";
import { mergeRestoredWorkspaceKeepingActiveExam } from "@/lib/domain/workspace-backups";
import { reconcileVerifiedExam } from "@/lib/domain/exam-workspace-recovery";
import { pruneMockExamHistory } from "@/lib/domain/mock-exams";
import { validAccountName, type StudentProfile } from "@/lib/domain/account-profile";
import type { EmailDeliveryMode } from "@/lib/domain/auth-email";
import type { AccountRole } from "@/lib/roles";
import { dynamicWorkspaceEnabled, type WorkspaceExperience } from "@/lib/domain/workspace-experience";
import type { AccountSetup, SetupInput } from "@/lib/domain/account-setup";
import { silenceOtherPlayers } from "@/lib/client/focus-sound";
import { setOfflineOwner } from "@/lib/client/offline-shell";
import { clearOfflinePractice } from "@/lib/client/offline-practice";
import { replacePrivateEntry } from "./onboarding/authHistory";
import { clearDraft } from "./onboarding/registrationDraft";
import type { StudentOnboarding } from "@/lib/domain/registration-onboarding";
import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
type Dependencies = {
  showToast: (message: string, error?: boolean) => void;
  onAccountReady: (role: AccountRole) => void;
  onLogout: () => void;
};
type SessionAccount = { staffExpiresAt?:number;serverTime?:number;setup?:AccountSetup; googleLinked?:boolean; emailVerified?:boolean; id: string; name: string; role: AccountRole; roleExperience?:WorkspaceExperience; workspaceExperience?: WorkspaceExperience };


/** Owns account lifecycle and local/cloud workspace persistence. */
export function useWorkspace({
  showToast,
  onAccountReady,
  onLogout,
}: Dependencies) {
  const [mode, setMode] = useState<Mode>("loading");
  const [sessionLoadAttempt, setSessionLoadAttempt] = useState(0);
  const retrySessionLoad = () => {
    setMode("loading");
    setSessionLoadAttempt(attempt => attempt + 1);
  };
  const [googleEnabled,setGoogleEnabled] = useState(false);
  const [googleLinked,setGoogleLinked] = useState(false);
  const [emailVerified,setEmailVerified] = useState(false);
  const [accountSetup,setAccountSetup] = useState<AccountSetup>();
  const [staffDeadline,setStaffDeadline]=useState<number>();
  useEffect(()=>{
    if(mode!=="cloud"||staffDeadline===undefined)return;
    let timer:ReturnType<typeof setTimeout>;
    const check=()=>{
      const remaining=staffDeadline-performance.now();
      clearTimeout(timer);
      if(remaining<=0)setSessionExpired(true);
      else timer=setTimeout(check,Math.min(remaining,2147483647));
    };
    check();
    window.addEventListener("pageshow",check);
    document.addEventListener("visibilitychange",check);
    return ()=>{clearTimeout(timer);window.removeEventListener("pageshow",check);document.removeEventListener("visibilitychange",check);};
  },[mode,staffDeadline]);
  const [sessionExpired,setSessionExpired] = useState(false);
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [storageProvider,setStorageProvider]=useState("");
  const [emailDelivery,setEmailDelivery]=useState<EmailDeliveryMode>("unavailable");
  const [accountRole, setAccountRole] = useState<AccountRole | null>(null);
  const [accountName, setAccountName] = useState("");
  const [workspaceExperience, setConfirmedExperience] = useState<WorkspaceExperience>("ai");
  const [workspaceExperienceBusy, setExperienceBusy] = useState(false);
  const [workspaceExperienceError, setExperienceError] = useState("");
  const experienceSaveLock = useRef(false);
  const [data, setData] = useState<Data | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  // An instructor choice creates a student
  // account and submits a separate admin-reviewed access request.
  const [onboardingRole, setOnboardingRole] = useState<"student"|"instructor"|"parent"|"center">("student");
  const [authInput, setAuthInput] = useState<{
    name: string;
    email: string;
    password: string;
  }>({
    name: "",
    email: "",
    password: "",
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);
  const [cloudConflict, setCloudConflict] = useState<string | null>(null);
  const [cloudRecoveryBusy, setCloudRecoveryBusy] = useState(false);
  const [restoreBusy,setRestoreBusy]=useState(false);
  const restoreLock=useRef(false);
  const [profileName, setProfileName] = useState("");
  const [profileTarget, setProfileTarget] = useState("1500");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileConflict, setProfileConflict] = useState(false);
  const profileLock = useRef(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const confirmedCloudData = useRef<Data | null>(null);
  const signingOut = useRef(false);
  const revisionRef = useRef<string | null>(null);
  const cloudAccountId = useRef<string | null>(null);
  const recovery = useRef<ReturnType<typeof recoveryStore> | null>(null);
  const cloudBlocked = useRef(false);
  const cloudWriteQueue = useRef<ReturnType<typeof createWriteQueue<Data>> | null>(null);
  const latestCloudData = useRef<Data | null>(null);
  latestCloudData.current = mode === "cloud" ? data : null;
  if (!cloudWriteQueue.current) {
    cloudWriteQueue.current = createWriteQueue<Data>(async (snapshot) => {
      // A conflict pauses the queue: never retry a stale revision blindly.
      if (cloudBlocked.current)
        throw new ApiError("Resolve the version conflict before saving.", 409);
      const expectedRevision = revisionRef.current;
      if (!expectedRevision)
        throw new Error("The saved version could not be identified. Export your work and reload safely.");
      try {
        const result = await req<{revision: string}>("/api/workspace", "PUT", {
          data: snapshot, expectedRevision,
        }, {accountId:cloudAccountId.current??undefined,timeoutMs:20000});
        revisionRef.current = result.revision;
        confirmedCloudData.current = snapshot;
        setCloudSaveError(null);
        if (latestCloudData.current === snapshot && cloudAccountId.current) {
          try { recovery.current?.clear(); } catch {}
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          cloudBlocked.current = true;
          setCloudSaveError(null);
          setCloudConflict(error.message);
        }
        throw error;
      }
    });
  }

  function hydrateCloudAccount(user: SessionAccount, serverData: Data, revision: string | undefined, started: number) {
    clearDraft();
    setOfflineOwner(user.role === "student" ? user.id : null);
    clearOfflinePractice(user.role === "student" ? user.id : undefined);
    setStaffDeadline(user.staffExpiresAt===undefined?undefined:started+user.staffExpiresAt-(user.serverTime??Date.now()));
    setAccountSetup(user.setup);
    setGoogleLinked(Boolean(user.googleLinked));
    setEmailVerified(Boolean(user.emailVerified));
    setSessionExpired(false);
    const userId = user.id;
    cloudAccountId.current = userId;
    setConfirmedExperience(user.role === "student" ? user.workspaceExperience ?? "ai" : user.roleExperience ?? "ai");
    setExperienceError("");
    revisionRef.current = revision ?? null;
    cloudBlocked.current = false;
    setCloudConflict(null);
    setCloudSaveError(null);
    setSaving(false);
    let candidate: Data | null = null;
    let matchesRevision=false;
    recovery.current = null;
    try {
      recovery.current = recoveryStore(userId, user.role, sessionStorage, localStorage);
      const raw = recovery.current.read();
      candidate = readRecoveryPayload(raw);
      matchesRevision=Boolean(candidate && raw && revision && JSON.parse(raw).revision===revision);
      if (raw && !candidate) recovery.current.clear();
      if (candidate && JSON.stringify(candidate) === JSON.stringify(serverData)) {
        recovery.current.clear();
        candidate = null;
      }
    } catch {
      // Restricted browser storage should not prevent sign-in.
    }
    if (candidate && !matchesRevision) {
      cloudBlocked.current = true;
      setCloudConflict("An unsaved workspace copy was recovered from this browser. Download it before loading the latest saved version.");
    }
    const selected = candidate ?? serverData;
    confirmedCloudData.current = serverData;
    setData(selected);
    setMode("cloud");
    setProfileName(user.name);
    setProfileTarget(String(selected.target));
    setProfileError(null);
    setProfileConflict(false);
  }

  const accountLoaded=useCommittedCallback(onAccountReady);
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const started = performance.now();
        const result = await req<{
          user: SessionAccount | null;
          data?: Data;
          cloudEnabled?: boolean;
          googleEnabled?:boolean;
          storageProvider?: string;
          emailDelivery?: EmailDeliveryMode;
          revision?: string;
        }>("/api/auth/me", "GET", undefined, { timeoutMs: 15000 });
        if (!live) return;
        if (result.user === undefined || (result.user && (!result.data || !result.revision)))
          throw new Error("Could not confirm the current session.");
        setGoogleEnabled(Boolean(result.googleEnabled));
        setStorageProvider(result.storageProvider??"");
        setEmailDelivery(result.emailDelivery??"unavailable");
        const entry = new URLSearchParams(window.location.search).get("entry");
        if (result.user && result.data && entry !== "reset" && entry !== "verify") {
          if (entry === "register") replacePrivateEntry("/");
          setCloudEnabled(true);
          setAccountRole(result.user.role);
          setAccountName(result.user.name);
          accountLoaded(result.user.role);
          hydrateCloudAccount(result.user, result.data, result.revision, started);
          return;
        }
        if (!result.user) { setOfflineOwner(null); clearOfflinePractice(); }
        setCloudEnabled(Boolean(result.cloudEnabled));
      } catch {
        if (live) setMode("unavailable");
        return;
      }
      setMode("auth");
    })();
    return () => {
      live = false;
    };
  }, [sessionLoadAttempt, accountLoaded]);
  useEffect(() => {
    if (sessionExpired || mode !== "cloud" || !data || data === confirmedCloudData.current) return;
    if (cloudAccountId.current) {
      try {
        // Keep a recovery copy until the matching snapshot is confirmed by the server.
        if (!recovery.current) throw new Error("Recovery storage unavailable.");
        // Never rebase a conflicting draft just because the user reloaded.
        recovery.current.write(recoveryPayload(data, undefined, cloudBlocked.current ? null : revisionRef.current));
      } catch {
        showToast("Browser recovery storage is unavailable. Keep this tab open until syncing finishes.", true);
      }
    }
    if (cloudBlocked.current) {
      setSaving(false);
      return;
    }
    setSaving(true);
    let pending=true;
    const flush = () => {
      if(!pending) return;
      pending=false;
      if (signingOut.current) return; // Sign-out flushes the current snapshot.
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
          setCloudSaveError("Your SAT progress has not been confirmed by your account. Check your connection and retry syncing.");
          showToast(`Save failed: ${e.message}`, true);
        });
    };
    const timer = setTimeout(flush, data.activePractice || data.activeExam ? 180 : 650);
    const hide = () => { if (document.hidden) flush(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
    };
  }, [data, mode, showToast,sessionExpired]);
  // Keep unsaved work in the revisioned recovery queue. Never hydrate a
  // different account into an expired tab without a fresh entry through login.
  useEffect(() => {
    if (mode !== "cloud") return;
    const expired = () => {
      const accountId=cloudAccountId.current;
      // An endpoint can reject one operation while the session is still valid.
      void req<{user:SessionAccount|null}>("/api/auth/me","GET",undefined,{timeoutMs:10000})
        .then(({user})=>{
          if(accountId && cloudAccountId.current===accountId && (user?.id!==accountId||user.role!==accountRole)) {
            setOfflineOwner(null);
            clearOfflinePractice(user?.role === "student" ? user.id : undefined);
            setSessionExpired(true);
          }
        }).catch(()=>{ /* Preserve the current page on a temporary outage. */ });
    };
    window.addEventListener("sat-session-expired", expired);
    const verify=()=>{if(!document.hidden)expired();};
    const interval=window.setInterval(verify,30000);
    document.addEventListener("visibilitychange",verify);
    window.addEventListener("online",verify);
    window.addEventListener("focus",verify);
    return () => {clearInterval(interval);document.removeEventListener("visibilitychange",verify);window.removeEventListener("online",verify);window.removeEventListener("sat-session-expired", expired);window.removeEventListener("focus",verify);};
  }, [mode,accountRole]);

  async function advanceAccountSetup(stage: AccountSetup["stage"]) {
    const accountId = cloudAccountId.current;
    if (!accountId || !accountSetup || signingOut.current) throw Error("Reopen your account.");
    const nextRevision = accountSetup.revision + 1;
    const matches = (value: AccountSetup) =>
      value?.role === accountSetup.role && value.stage === stage && value.revision === nextRevision;
    let setup: AccountSetup;
    try {
      const result = await req<{setup:AccountSetup}>("/api/auth/setup","PUT",
        {stage,expectedRevision:accountSetup.revision},{accountId,timeoutMs:15000});
      if (!matches(result.setup)) throw Error("Could not confirm the saved setup.");
      setup = result.setup;
    } catch (error) {
      // The write may have committed even if the reply was interrupted. Confirm
      // the exact transition without replaying the write or hydrating a different user.
      if (error instanceof ApiError && error.status < 500 && error.status !== 409) throw error;
      const session = await req<{user:SessionAccount|null}>("/api/auth/me","GET",undefined,{timeoutMs:10000})
        .catch(() => null);
      if (!session) throw Error("Could not confirm your setup. Check your connection and try again.");
      const { user } = session;
      if (user?.id !== accountId || user.role !== accountRole || !user.emailVerified) {
        if (cloudAccountId.current === accountId) setSessionExpired(true);
        throw Error("Your session changed. Sign in again.");
      }
      if (!user.setup || !matches(user.setup)) {
        if (user.setup?.revision !== accountSetup.revision)
          throw Error("Setup changed elsewhere. Reload to continue.");
        throw Error("Setup was not saved. Please try again.");
      }
      setup = user.setup;
    }
    if (cloudAccountId.current !== accountId || signingOut.current) throw Error("Account changed.");
    setAccountSetup(setup);
  }

  // Warn before closing the tab if there is a cloud update still pending.
  useEffect(() => {
    if (mode !== "cloud" || (!saving && !cloudConflict && !cloudSaveError)) return;
    const warnOnExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, [mode, saving, cloudConflict, cloudSaveError]);
  const changeData = useCallback((update: (previous: Data) => Data) => {
    if (signingOut.current) return;
    setData((prev) => (prev ? update(prev) : prev));
  }, []);
  const signin = async (
    e: FormEvent<HTMLFormElement>,
    studentOnboarding?: StudentOnboarding,
    signupExperience?: WorkspaceExperience,
    setup?: SetupInput,
    invitation?:string,
    authenticator?:string,
  ) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const started = performance.now();
      const result = await req<{
        verificationRequired?:boolean;email?:string;
        emailDelivery?:EmailDeliveryMode;
        staffRequestSubmitted?:boolean;
        user?: SessionAccount;
        data?: Data;
        revision?: string;
      }>(`/api/auth/${authMode}`, "POST",
        authMode === "register"
          ? {...authInput,setup,invitation,role:onboardingRole==="instructor"?"student":onboardingRole,
              requestedRole:onboardingRole==="instructor"?"instructor":undefined,
              ...(onboardingRole==="student" ? {studentOnboarding, workspaceExperience: signupExperience} : {})}
          : {...authInput,authenticator});
      if(result.verificationRequired) {
        clearDraft();
        setAuthInput({name:"",email:result.email??authInput.email,password:""});
        if(result.emailDelivery)setEmailDelivery(result.emailDelivery);
        return {
          verificationRequired:true,email:result.email??authInput.email,
          emailDelivery:result.emailDelivery??emailDelivery,
        };
      }
      if(!result.user||!result.data)
        throw new Error("Your account response was incomplete. Please try signing in again.");
      let successMessage = result.staffRequestSubmitted
        ? "Welcome back. Your instructor access request is pending administrator approval."
        : authMode === "register"
        ? (onboardingRole==="parent"?"Parent account created.":
            onboardingRole==="center"?"Learning center account created.":"Account created.")
        : "Welcome back!";
      let staffRequestError = false;
      if (authMode === "register" && onboardingRole === "instructor") {
        try {
          await req("/api/access-requests", "POST", {role:"instructor"});
          successMessage = "Account created. Your instructor request is pending administrator approval.";
        } catch {
          staffRequestError = true;
          successMessage = "Account created as a student. The instructor request could not be submitted; request instructor access from your workspace.";
        }
      }
      setAccountRole(result.user.role);
      setAccountName(result.user.name);
      silenceOtherPlayers();
      onAccountReady(result.user.role);
      hydrateCloudAccount(result.user, result.data, result.revision, started);
      setAuthInput({name:"",email:"",password:""});
      showToast(successMessage,staffRequestError);
      return {verificationRequired:false};
    } catch (e) {
      const error = e instanceof Error ? e.message : "Account access failed. Please try again.";
      showToast(error, true);
      return {verificationRequired:false,error};
    } finally {
      setAuthBusy(false);
    }
  };
  async function setWorkspaceExperience(next: WorkspaceExperience) {
    if (!dynamicWorkspaceEnabled) return;
    const accountId = cloudAccountId.current;
    const experienceEndpoint = accountRole==="student"?"/api/account/workspace-experience":"/api/account/role-experience?role="+accountRole;
    if (mode !== "cloud" || !accountRole || !accountId ||
        signingOut.current || experienceSaveLock.current || next === workspaceExperience) return;

    experienceSaveLock.current = true;
    setExperienceBusy(true);
    setExperienceError("");
    const options = { accountId, timeoutMs: 15000 };
    try {
      const result = await req<{ workspaceExperience: WorkspaceExperience }>(experienceEndpoint, "PUT", {
        expectedWorkspaceExperience: workspaceExperience,
        workspaceExperience: next,
      }, options);
      if (result.workspaceExperience !== next) throw Error("The saved workspace could not be confirmed.");
      if (cloudAccountId.current === accountId) setConfirmedExperience(next);
    } catch (error) {
      if (cloudAccountId.current !== accountId) return;
      // A second tab or a lost response can leave the saved choice ahead of this tab.
      const latest = await req<{ workspaceExperience: WorkspaceExperience }>(
        experienceEndpoint, "GET", undefined, options,
      ).catch(() => null);
      if (cloudAccountId.current !== accountId) return;
      if (latest?.workspaceExperience === "ai" || latest?.workspaceExperience === "dynamic") {
        setConfirmedExperience(latest.workspaceExperience);
        if (latest.workspaceExperience === next) return;
      }
      setExperienceError(error instanceof Error ? error.message : "Could not save your workspace choice. Try again.");
    } finally {
      experienceSaveLock.current = false;
      setExperienceBusy(false);
    }
  }
  const logout = async () => {
    if (signingOut.current) return;
    if (profileLock.current || restoreLock.current || cloudRecoveryBusy || experienceSaveLock.current) {
      showToast("Wait for the workspace update to finish before signing out.", true);
      return;
    }
    if (mode === "cloud") {
      if (cloudBlocked.current) {
        showToast("Saving is paused. Download your unsaved copy, then load the latest saved version before signing out.", true);
        return;
      }
      signingOut.current = true;
      setLogoutBusy(true);
      try {
        await cloudWriteQueue.current!.idle();
        const snapshot = latestCloudData.current;
        if (snapshot && snapshot !== confirmedCloudData.current)
          await cloudWriteQueue.current!.enqueue(snapshot);
        await req("/api/auth/logout", "POST", {}, {
          accountId: cloudAccountId.current ?? undefined,
        });
      } catch (e) {
        if (latestCloudData.current !== confirmedCloudData.current)
          setCloudSaveError("Your latest changes still need to sync. Retry saving or export a backup.");
        setSaving(false);
        showToast(`Could not safely sign out: ${(e as Error).message}`, true);
        return;
      } finally {
        signingOut.current = false;
        setLogoutBusy(false);
      }
    }
    setOfflineOwner(null);
    clearOfflinePractice();
    setMode("auth");
    setSaving(false);
    revisionRef.current = null;
    confirmedCloudData.current = null;
    cloudAccountId.current = null;
    cloudBlocked.current = false;
    setCloudConflict(null);
    setCloudSaveError(null);
    setData(null);
    setAccountSetup(undefined);
    setSessionExpired(false);
    setGoogleLinked(false);
    setEmailVerified(false);
    setAccountRole(null);
    setAccountName("");
    setConfirmedExperience("ai");
    setExperienceError("");
    setProfileError(null);
    setProfileConflict(false);
    setAuthMode("login");
    setOnboardingRole("student");
    setAuthInput({
      name: "",
      email: "",
      password: "",
    });
    onLogout();
    showToast("You have signed out.");
  };
  const recoverLatestCloud = async () => {
    const accountId = cloudAccountId.current;
    if (!accountId || !cloudConflict || cloudRecoveryBusy || mode !== "cloud" || profileLock.current) return;
    if (!confirm("This will replace the on-screen unsaved version with the latest saved version. Download a JSON backup first if you need those edits. Continue?")) return;
    setCloudRecoveryBusy(true);
    try {
      // Wait for any older in-flight writes before unpausing the queue.
      await cloudWriteQueue.current!.idle();
      const result = await req<{data: Data; revision: string}>(
        "/api/workspace", "GET", undefined, { accountId },
      );
      if (!result.revision || !result.data)
        throw new Error("The latest saved workspace could not be verified.");
      let restored = result.data;
      let confirmedRevision = result.revision;
      // Exam answers live on a separate, independently verified service.
      // A cloud workspace can be behind it even when it already contains the
      // active-exam pointer. Verify BOTH the recovered browser pointer and
      // the pointer present in the latest cloud workspace.
      const checkpoint = restored.activeExam ?? data?.activeExam;
      if (checkpoint && /^[a-zA-Z0-9-]{10,100}$/.test(checkpoint.id)) {
        const response = await fetch("/api/exams/"+encodeURIComponent(checkpoint.id),{
          headers:{
            "X-SAT-Request":"1",
            "X-Exam-Token":checkpoint.accessToken,
          },
          cache:"no-store",
          signal:AbortSignal.timeout(8000),
        });
        if (response.ok) {
          const verified = await response.json() as Pick<
            import("@/lib/domain/exam-types").MockExamView,
            "id"|"moduleIndex"|"module"|"result"
          >;
          const reconciled = reconcileVerifiedExam(restored,data?.activeExam,verified);
          if(reconciled!==restored){
            const saved=await req<{revision:string}>("/api/workspace","PUT",{
              data:reconciled,expectedRevision:result.revision,
            });
            restored=reconciled;
            confirmedRevision=saved.revision;
          }
        }else if(response.status>=500){
          // Do not discard a recoverable exam on a temporary service error.
          throw Error("Could not verify your active SAT exam. Retry recovery after the exam service responds.");
        }
      }
      if (cloudAccountId.current) {
        try { recovery.current?.clear(); } catch {}
      }
      confirmedCloudData.current = restored;
      revisionRef.current = confirmedRevision;
      cloudBlocked.current = false;
      setData(restored);
      setProfileName(accountName || restored.name);
      setProfileTarget(String(restored.target));
      setCloudConflict(null);
      setCloudSaveError(null);
      setSaving(false);
      showToast(restored !== result.data
        ? "Latest saved workspace loaded. Your verified unfinished SAT exam was preserved."
        : "Latest saved workspace loaded. Saving is available again.");
    } catch (error) {
      showToast(`Reload failed: ${(error as Error).message}`, true);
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
        showToast("SAT progress saved to your account.");
      }
    }catch(e){
      if(e instanceof ApiError && e.status===409){
        setSaving(false);
        return; // Conflict banner has the explicit recovery options.
      }
      setCloudSaveError("Save failed again. Your edits remain in this browser. Check your connection and retry syncing.");
      setSaving(false);
      showToast(`Save retry failed: ${(e as Error).message}`,true);
    }
  };
  const retryLatest=useCommittedCallback(retryCloudSave);
  const retryAttempts=useRef(0);
  useEffect(()=>{
    if(!cloudSaveError){retryAttempts.current=0;return;}
    if(sessionExpired || cloudBlocked.current || mode!=="cloud" || saving)return;
    const retry=()=>void retryLatest();
    window.addEventListener("online",retry);
    const timer=retryAttempts.current<4 && navigator.onLine ? window.setTimeout(()=>{
      retryAttempts.current++;
      retry();
    },2000*2**retryAttempts.current):undefined;
    return ()=>{window.clearTimeout(timer);window.removeEventListener("online",retry);};
  },[cloudSaveError,mode,saving,retryLatest,sessionExpired]);
  const refreshProfile = async () => {
    if (mode !== "cloud" || profileLock.current || !cloudAccountId.current) return;
    const accountId = cloudAccountId.current;
    profileLock.current = true;
    setProfileBusy(true);
    setProfileError(null);
    try {
      const result = await req<{ user: { id: string; name: string; role: AccountRole } }>(
        "/api/account/profile", "GET", undefined, { timeoutMs: 15000, accountId },
      );
      if (cloudAccountId.current !== accountId || result.user?.id !== accountId)
        throw new Error("Your account changed. Sign in again to edit this profile.");
      if(result.user.role!==accountRole) {setOfflineOwner(null); clearOfflinePractice(); setSessionExpired(true);return;}
      setAccountName(result.user.name);
      setProfileName(result.user.name);
      setProfileConflict(false);
      showToast("Current account name loaded. Review it before saving another change.");
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "Could not load your current profile.");
    } finally {
      profileLock.current = false;
      setProfileBusy(false);
    }
  };
  const updateProfile = async (e: FormEvent<HTMLFormElement>, studentProfile?: StudentProfile) => {
    e.preventDefault();
    if (profileLock.current) return;
    setProfileError(null);
    const name = profileName.trim(),
      target = Number(profileTarget);
    const studentWorkspace = mode !== "cloud" || accountRole === "student";
    if (!validAccountName(profileName)) {
      setProfileError("Your name must contain 2–60 characters without line breaks.");
      return;
    }
    if (studentWorkspace && !validTarget(target)) {
      setProfileError("Target must be 400–1600 in 10-point increments.");
      return;
    }
    const profileUpdate = studentProfile ? { studentProfile: Object.keys(studentProfile).length ? studentProfile : undefined } : {};
    if (mode !== "cloud") {
      changeData((d) => ({ ...d, ...profileUpdate, name, target }));
      setProfileName(name);
      showToast("Profile and target saved.");
      return;
    }
    if (studentWorkspace && (cloudBlocked.current || cloudRecoveryBusy || restoreLock.current || cloudSaveError)) {
      setProfileError("Finish syncing or resolving your workspace changes before saving this profile.");
      return;
    }
    const accountId = cloudAccountId.current;
    if (!accountId) {
      setProfileError("Sign in again before changing your account profile.");
      return;
    }
    profileLock.current = true;
    setProfileBusy(true);
    setProfileConflict(false);
    try {
      const result = await req<{ user: { id: string; name: string; role: AccountRole } }>(
        "/api/account/profile", "PUT", { name, expectedName: accountName }, { timeoutMs: 15000, accountId },
      );
      if (cloudAccountId.current !== accountId || result.user?.id !== accountId)
        throw new Error("Your account changed. Sign in again to edit this profile.");
      if(result.user.role!==accountRole) {setOfflineOwner(null); clearOfflinePractice(); setSessionExpired(true);return;}
      setAccountName(result.user.name);
      setProfileName(result.user.name);
      if (studentWorkspace && result.user.role === "student") {
        // The account update and workspace revision are independent. Preserve
        // all current study data and let the existing serialized queue sync it.
        changeData((previous) => ({ ...previous, ...profileUpdate, name: result.user.name, target }));
        showToast(cloudBlocked.current
          ? "Account name saved. Your workspace profile still needs sync recovery."
          : "Account name saved. Your SAT goal and workspace profile are syncing.");
      } else showToast("Account name saved.");
    } catch (error) {
      setProfileConflict(error instanceof ApiError && error.status === 409);
      setProfileError(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      profileLock.current = false;
      setProfileBusy(false);
    }
  };
  const restoreDailyBackup=async(date:string,expectedBackupRevision:string):Promise<void>=>{
    if(mode!=="cloud" || accountRole!=="student")
      throw Error("Sign in to your private SAT student workspace before restoring.");
    if(profileLock.current || restoreLock.current || saving || cloudRecoveryBusy ||
       cloudBlocked.current || cloudSaveError)
      throw Error("Finish syncing or resolving your changes before restoring. Export any unsaved work first.");
    if(data?.activeExam)
      throw Error("Finish your active SAT exam before restoring older progress.");
    const expectedRevision=revisionRef.current;
    if(!expectedRevision)throw Error("The saved version could not be identified. Reload safely.");
    if(!/^[a-f0-9]{64}$/.test(expectedBackupRevision))
      throw Error("Open the verified recovery snapshot before restoring.");
    const startingData=data;
    restoreLock.current=true;
    setRestoreBusy(true);
    let restoreAttempted=false;
    try {
      // Drain any previously queued writes; never race recovery with this
      // browser's own pending autosave pipeline.
      await cloudWriteQueue.current?.idle();
      if(cloudBlocked.current || latestCloudData.current!==startingData ||
         revisionRef.current!==expectedRevision)
        throw Error("Your workspace changed during recovery. Review the newest data before trying again.");
      restoreAttempted=true;
      const result=await req<{data:Data;revision:string;restoredDate:string}>(
        "/api/workspace/backups","POST",{date,expectedRevision,expectedBackupRevision},
        { accountId: cloudAccountId.current ?? undefined },
      );
      if(!result.revision || !result.data)
        throw Error("The server did not confirm the restored workspace.");
      revisionRef.current=result.revision;
      confirmedCloudData.current=result.data;
      setData(result.data);
      setProfileName(accountName || result.data.name);
      setProfileTarget(String(result.data.target));
      setCloudSaveError(null);
      setCloudConflict(null);
      try {
        if(cloudAccountId.current)
          recovery.current?.clear();
      }catch {}
      showToast(result.restoredDate==="undo"?"Previous workspace restored.":"Your "+result.restoredDate+" backup was restored and confirmed in your account.");
    }catch(e){
      if(e instanceof ApiError && e.status===409){
        cloudBlocked.current=true;
        setCloudConflict("Your saved work changed since you opened this backup. Export local changes and load the latest saved version before trying again.");
      }
      throw e;
    }finally{
      // A response can be lost after archive writes succeeded. Re-read the
      // authoritative history even when the overall restore did not confirm.
      if(restoreAttempted)setHistoryRevision(value=>value+1);
      restoreLock.current=false;
      setRestoreBusy(false);
    }
  };
  const loadBackup = async (file: File | undefined) => {
    const accountId = cloudAccountId.current;
    if (!file || !accountId || mode !== "cloud" || accountRole !== "student") return;
    let archiveAttempted=false;
    let importLocked = false;
    const startingData = latestCloudData.current;
    const startingRevision = revisionRef.current;
    try {
      if(profileLock.current)
        throw Error("Finish your account profile update before importing a backup.");
      if(restoreLock.current)
        throw Error("Finish restoring your daily snapshot before importing another backup.");
      if (signingOut.current || cloudBlocked.current || cloudSaveError || cloudRecoveryBusy || saving)
        throw Error("Finish syncing or resolve the workspace recovery message before importing a backup.");
      if (file.size > 20 * 1024 * 1024)
        throw Error("Backup is too large (max 20 MiB).");
      restoreLock.current = true;
      importLocked = true;
      setRestoreBusy(true);
      const imported = parseImport(JSON.parse(await file.text()));
      await cloudWriteQueue.current?.idle();
      if (cloudBlocked.current || cloudAccountId.current !== accountId ||
          latestCloudData.current !== startingData || revisionRef.current !== startingRevision)
        throw Error("Your workspace changed. Review the latest version before importing.");
      if (!confirm(
        "Replace your saved progress with this backup? This keeps any current unfinished SAT exam, but may replace newer scores and study tasks. Download your current JSON backup first if needed.",
      )) return;
      if (imported.mockExams?.length) {
        // Confirm permanent storage before shrinking the recent workspace cache.
        let batch: NonNullable<Data["mockExams"]> = [];
        let bytes = 20;
        for (const result of imported.mockExams) {
          const size = new TextEncoder().encode(JSON.stringify(result)).length + 1;
          if (size > 1_900_000) throw Error("An exam result exceeds the safe import size. Keep your original backup.");
          if (batch.length && (bytes + size > 1_900_000 || batch.length >= 20)) {
            archiveAttempted=true;
            await req("/api/exams/history", "POST", { records: batch }, { accountId });
            batch = []; bytes = 20;
          }
          batch.push(result); bytes += size;
        }
        if (batch.length) {
          archiveAttempted=true;
          await req("/api/exams/history", "POST", { records: batch }, { accountId });
        }
        imported.mockExams = pruneMockExamHistory(imported.mockExams);
      }
      if (cloudAccountId.current !== accountId || signingOut.current || cloudBlocked.current ||
          latestCloudData.current !== startingData || revisionRef.current !== startingRevision)
        throw Error("Your workspace changed. Review your saved work before importing again.");
      const restored = mergeRestoredWorkspaceKeepingActiveExam(imported, startingData);
      setData(restored);
      setProfileName(accountName || restored.name);
      setProfileTarget(String(restored.target));
      showToast("Backup loaded in this browser. Account save pending.");
    } catch (e) {
      showToast((e as Error).message, true);
    } finally {
      // Older imports can leave the same recent-cache IDs. Partial batch
      // failures can still add durable records, so refresh after any attempt.
      if(archiveAttempted)setHistoryRevision(value=>value+1);
      if (importLocked) {
        restoreLock.current = false;
        setRestoreBusy(false);
      }
    }
  };
  const isPracticeSaved = useCallback((id: string) =>
    confirmedCloudData.current?.practices.some(record => record.id === id) ?? false, []);
  return {
    isPracticeSaved,
    mode,
    retrySessionLoad,
    googleEnabled, googleLinked, emailVerified, accountSetup, advanceAccountSetup, sessionExpired,
    cloudEnabled,
    storageProvider,
    emailDelivery,
    accountRole,
    accountId: cloudAccountId.current,
    accountName,
    workspaceExperience,
    workspaceExperienceBusy,
    workspaceExperienceError,
    setWorkspaceExperience,
    data,
    setData,
    authMode,
    setAuthMode,
    onboardingRole,
    setOnboardingRole,
    authInput,
    setAuthInput,
    authBusy,
    saving,
    cloudSaveError,
    retryCloudSave,
    cloudConflict,
    cloudRecoveryBusy,
    recoverLatestCloud,
    restoreBusy,
    restoreDailyBackup,
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    profileBusy,
    profileError,
    profileConflict,
    refreshProfile,
    historyRevision,
    changeData,
    signin,
    logout,
    logoutBusy,
    updateProfile,
    loadBackup,
  };
}
