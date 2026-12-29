"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, request } from "@/lib/client/api";
import {
  defaultWorkspaceAppearance,
  type WorkspaceAppearance,
} from "@/lib/domain/workspace-appearance";

import {
  appearanceFeature,
  appearanceFromPreferences,
  appearancePreferencePatch,
} from "@/lib/domain/appearance-preferences";
import type { EntitlementSnapshot } from "@/lib/domain/entitlements";

const endpoint = "/api/account/entitlements";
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
    access: EntitlementSnapshot;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const access = saved?.accountId === accountId ? saved?.access : undefined;
  const preferences=access?.preferences;
  const snapshot = useMemo(
    () =>
      preferences && {
        revision: preferences.revision,
        appearance: appearanceFromPreferences(
          preferences.values,
          defaultWorkspaceAppearance,
        ),
      },
    [preferences],
  );
  const sequence = useRef(0);

  const load = useCallback(async () => {
    if (!accountId) return;
    const ticket = ++sequence.current;
    setError("");
    setBusy(true);
    try {
      const next = await request<EntitlementSnapshot>(
        endpoint,
        "GET",
        undefined,
        { accountId, timeoutMs: 12000 },
      );
      if (activeAccount.current === accountId && sequence.current === ticket) {
        setSaved((previous) => {
          if (
            previous?.accountId === accountId &&
            JSON.stringify(previous.access.preferences) ===
              JSON.stringify(next.preferences)
          )
            next.preferences = previous.access.preferences;
          return { accountId, access: next };
        });
        setConflict(false);
      }
    } catch (error) {
      if (activeAccount.current === accountId && sequence.current === ticket)
        setError(message(error));
    } finally {
      if (activeAccount.current === accountId && sequence.current === ticket)
        setBusy(false);
    }
  }, [accountId]);

  const invalidate = useCallback(() => { sequence.current++; }, []);
  useEffect(() => {
    setError("");
    setConflict(false);
    setBusy(false);
    setSaved(null);
    if (accountId) void load();
    return invalidate;
  }, [accountId, load, invalidate]);

  useEffect(() => {
    if (!accountId || !access) return;
    const refresh = () => {
      if (!requestPending.current && !document.hidden) void load();
    };
    const expiry = Date.parse(access.activePlan?.endsAt ?? "") - Date.now();
    const timer = setTimeout(
      refresh,
      expiry > 0 ? Math.min(expiry + 100, 60000) : 60000,
    );
    window.addEventListener("focus", refresh);
    window.addEventListener("online",refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online",refresh);
    };
  }, [accountId, access, load]);

  async function save(appearance: WorkspaceAppearance, cards?: string[] | null) {
    if (
      !accountId ||
      !snapshot ||
      !access ||
      busy ||
      conflict ||
      requestPending.current
    )
      return false;
    const preferences = appearancePreferencePatch(
      snapshot.appearance,
      appearance,
    );
    if (cards !== undefined) preferences.dashboardLayout = cards;
    if (!Object.keys(preferences).length) return true;
    requestPending.current = true;
    setError("");
    setBusy(true);
    try {
      const next = await request<EntitlementSnapshot["preferences"]>(
        endpoint + "/preferences",
        "PUT",
        {
          preferences,
          expectedRevision: snapshot.revision,
        },
        { accountId, timeoutMs: 15000 },
      );
      if (activeAccount.current !== accountId) return false;
      setSaved({ accountId, access: { ...access, preferences: next } });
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
    access,
    allowed: (key: keyof WorkspaceAppearance) =>
      Boolean(access?.features[appearanceFeature(key)].allowed),
    appearance: snapshot?.appearance ?? defaultWorkspaceAppearance,
    busy,
    conflict,
    error,
    load,
    save,
  };
}
