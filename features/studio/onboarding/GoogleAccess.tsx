"use client";

import { useEffect, useState } from "react";
import { request } from "@/lib/client/api";

export function GoogleAccess({
  accountId,
  linked = false,
  disabled = false,
}: {
  accountId?: string;
  linked?: boolean;
  disabled?: boolean;
}) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!accountId || !url.searchParams.has("google")) return;
    if (url.searchParams.get("google") === "failed")
      setError(
        "Linking didn’t finish. Check that both accounts use the same verified address and try again.",
      );
    url.searchParams.delete("google");
    window.history.replaceState(null, "", url);
    document.getElementById("google-settings")?.focus();
  }, [accountId]);
  const label = !accountId
    ? "Continue with Google"
    : linked
      ? "Disconnect Google"
      : "Link Google account";

  async function begin() {
    if (busy || disabled) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ url?: string; ok?: boolean }>(
        "/api/auth/google",
        "POST",
        accountId
          ? { intent: linked ? "unlink" : "link", password }
          : { intent: "login" },
        { accountId, timeoutMs: 15000 },
      );
      if (linked && result.ok) {
        window.location.reload();
        return;
      }
      const url = new URL(result.url ?? "");
      if (url.origin !== "https://accounts.google.com")
        throw Error("Google sign-in is unavailable.");
      window.location.assign(url.href);
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setPassword("");
    }
  }

  const action = (
    <>
      <button
        className="btn secondary wide"
        type={accountId ? "submit" : "button"}
        disabled={busy || disabled}
        onClick={accountId ? undefined : begin}
      >
        {!accountId && (
          <strong aria-hidden="true" className="auth-google-mark">
            G
          </strong>
        )}
        {busy ? "Please wait…" : label}
      </button>
      {error && (
        <p role="alert" className="hybrid-auth-error">
          {error}
        </p>
      )}
    </>
  );
  if (!accountId)
    return (
      <>
        {action}
        <p className="hybrid-auth-step-copy">
          Use a Google account you’ve linked in Settings.
        </p>
      </>
    );
  return (
    <section
      className="card"
      id="google-settings"
      tabIndex={-1}
      aria-label="Google sign-in"
    >
      <h3>Google sign-in</h3>
      <p>
        {linked
          ? "Google is linked. Disconnecting signs out other sessions. Your password still works."
          : "Confirm your password, then choose the Google account with the same verified email."}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void begin();
        }}
      >
        <label className="field">
          Current password
          <input
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
            disabled={busy || disabled}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {action}
      </form>
    </section>
  );
}
