"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, request } from "@/lib/client/api";
import {
  defaultWorkspaceAppearance,
  type WorkspaceAppearance,
  type WorkspaceAppearanceSnapshot,
} from "@/lib/domain/workspace-appearance";

const endpoint = "/api/account/workspace-appearance";
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Appearance settings are unavailable.";

export function useStudentAppearance(accountId: string | null) {
  const activeAccount = useRef(accountId);
  const requestPending = useRef(false);
  activeAccount.current = accountId;
  const [saved, setSaved] = useState<{
    accountId: string;
    snapshot: WorkspaceAppearanceSnapshot;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const snapshot = saved?.accountId === accountId ? saved?.snapshot : undefined;

  const load = useCallback(async () => {
    if (!accountId) return;
    setError("");
    setBusy(true);
    try {
      const snapshot = await request<WorkspaceAppearanceSnapshot>(
        endpoint,
        "GET",
        undefined,
        { accountId, timeoutMs: 12000 },
      );
      if (activeAccount.current === accountId) {
        setSaved({ accountId, snapshot });
        setConflict(false);
      }
    } catch (error) {
      if (activeAccount.current === accountId) setError(message(error));
    } finally {
      if (activeAccount.current === accountId) setBusy(false);
    }
  }, [accountId]);

  useEffect(() => {
    setError("");
    setConflict(false);
    setBusy(false);
    if (!accountId) setSaved(null);
    else void load();
  }, [accountId, load]);

  async function save(appearance: WorkspaceAppearance) {
    if (!accountId || !snapshot || busy || conflict || requestPending.current)
      return false;
    requestPending.current = true;
    setError("");
    setBusy(true);
    try {
      const next = await request<WorkspaceAppearanceSnapshot>(
        endpoint,
        "PUT",
        {
          appearance,
          expectedRevision: snapshot.revision,
        },
        { accountId, timeoutMs: 15000 },
      );
      if (activeAccount.current !== accountId) return false;
      setSaved({ accountId, snapshot: next });
      return true;
    } catch (error) {
      if (activeAccount.current === accountId) {
        setError(message(error));
        setConflict(error instanceof ApiError && error.status === 409);
      }
      return false;
    } finally {
      requestPending.current = false;
      if (activeAccount.current === accountId) setBusy(false);
    }
  }

  return {
    snapshot,
    appearance: snapshot?.appearance ?? defaultWorkspaceAppearance,
    busy,
    conflict,
    error,
    load,
    save,
  };
}
