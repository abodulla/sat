"use client";
import { type Mode } from "@/features/studio/model";
import { request as req } from "@/lib/client/api";
import { createWriteQueue } from "@/lib/client/write-queue";
import type { Data } from "@/lib/core";
import { demoData, emptyData, parseImport, validTarget } from "@/lib/core";
import type { AccountRole } from "@/lib/roles";
import type { FormEvent } from "react";
import { useEffect, useRef, useState } from "react";
type Dependencies = {
  showToast: (message: string, error?: boolean) => void;
  onDashboard: () => void;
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
  const [data, setData] = useState<Data | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authInput, setAuthInput] = useState<{
    name: string;
    email: string;
    password: string;
    role: AccountRole;
    instructorCode: string;
  }>({
    name: "",
    email: "",
    password: "",
    role: "student",
    instructorCode: "",
  });
  const [authBusy, setAuthBusy] = useState(false);
  const [instructorInvite, setInstructorInvite] = useState("");
  const [instructorUpgradeBusy, setInstructorUpgradeBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileTarget, setProfileTarget] = useState("1500");
  const cloudSkip = useRef(true);
  const revisionRef = useRef<string | null>(null);
  const cloudWriteQueue = useRef<ReturnType<typeof createWriteQueue<Data>> | null>(null);
  const latestCloudData = useRef<Data | null>(null);
  latestCloudData.current = mode === "cloud" ? data : null;
  if (!cloudWriteQueue.current) {
    cloudWriteQueue.current = createWriteQueue<Data>((snapshot) =>
      req<{revision:string}>("/api/workspace", "PUT", { data: snapshot,
        expectedRevision: revisionRef.current ?? undefined }).then(result => {
          revisionRef.current = result.revision;
        }),
    );
  }
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const result = await req<{
          user: { id: string; name: string; role: AccountRole } | null;
          data?: Data;
          cloudEnabled?: boolean;
          revision?: string;
        }>("/api/auth/me");
        if (!live) return;
        if (result.user && result.data) {
          setCloudEnabled(true);
          revisionRef.current = result.revision ?? null;
          setAccountRole(result.user.role);
          cloudSkip.current = true;
          setMode("cloud");
          setData(result.data);
          setProfileName(result.data.name);
          setProfileTarget(String(result.data.target));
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
    setSaving(true);
    const timer = setTimeout(() => {
      cloudWriteQueue.current!
        .enqueue(data)
        .then(() => {
          if (latestCloudData.current === data) setSaving(false);
        })
        .catch((e: Error) => {
          if (latestCloudData.current === data) setSaving(false);
          showToast(`Cloud save failed: ${e.message}`, true);
        });
    }, 650);
    return () => {
      clearTimeout(timer);
    };
  }, [data, mode, showToast]);
  // Warn before closing the tab if there is a cloud update still pending.
  useEffect(() => {
    if (mode !== "cloud" || !saving) return;
    const warnOnExit = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnOnExit);
    return () => window.removeEventListener("beforeunload", warnOnExit);
  }, [mode, saving]);
  function changeData(update: (previous: Data) => Data) {
    setData((prev) => (prev ? update(prev) : prev));
  }
  const initLocal = (kind: "local" | "demo") => {
    const fresh = kind === "demo" ? demoData() : emptyData();
    revisionRef.current = null;
    setData(fresh);
    setMode(kind);
    setAccountRole(null);
    onDashboard();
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
        user: { id: string; name: string; role: AccountRole };
        data: Data;
        revision?: string;
      }>(`/api/auth/${authMode}`, "POST", authInput);
      revisionRef.current = result.revision ?? null;
      setAccountRole(result.user.role);
      cloudSkip.current = true;
      setData(result.data);
      setMode("cloud");
      setProfileName(result.data.name);
      setProfileTarget(String(result.data.target));
      onDashboard();
      localStorage.removeItem("sat-studio-mode-v2");
      showToast(authMode === "register" ? "Account created!" : "Welcome back!");
    } catch (e) {
      showToast((e as Error).message, true);
    } finally {
      setAuthBusy(false);
    }
  };
  const upgradeInstructor = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      !confirm(
        "Changing to instructor access means you will no longer take assignments as a student. Your SAT history will be preserved. Continue?",
      )
    )
      return;
    setInstructorUpgradeBusy(true);
    try {
      const result = await req<{ user: { role: AccountRole } }>(
        "/api/auth/activate-instructor",
        "POST",
        { instructorCode: instructorInvite },
      );
      setAccountRole(result.user.role);
      setInstructorInvite("");
      showToast("Instructor access activated. You can now create classrooms.");
    } catch (e) {
      showToast((e as Error).message, true);
    } finally {
      setInstructorUpgradeBusy(false);
    }
  };
  const logout = async () => {
    if (mode === "cloud") {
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
    setData(null);
    setAccountRole(null);
    setAuthMode("login");
    setAuthInput({
      name: "",
      email: "",
      password: "",
      role: "student",
      instructorCode: "",
    });
    onLogout();
    showToast("You have signed out.");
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
    showToast("Profile and target saved.");
  };
  const loadBackup = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024)
        throw Error("Backup is too large (max 2 MiB).");
      const imported = parseImport(JSON.parse(await file.text()));
      if (!confirm("Replace your current progress with this backup?")) return;
      setData(imported);
      setProfileName(imported.name);
      setProfileTarget(String(imported.target));
      showToast("Backup restored successfully.");
    } catch (e) {
      showToast((e as Error).message, true);
    }
  };
  return {
    mode,
    cloudEnabled,
    accountRole,
    data,
    setData,
    authMode,
    setAuthMode,
    authInput,
    setAuthInput,
    authBusy,
    instructorInvite,
    setInstructorInvite,
    instructorUpgradeBusy,
    saving,
    profileName,
    setProfileName,
    profileTarget,
    setProfileTarget,
    changeData,
    initLocal,
    signin,
    upgradeInstructor,
    logout,
    updateProfile,
    loadBackup,
  };
}
