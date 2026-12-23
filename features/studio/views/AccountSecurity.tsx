"use client";

import { useRef, useState, type FormEvent } from "react";

export function AccountSecurity({
  accountId,
  disabled,
  linked,
}: {
  accountId: string;
  disabled: boolean;
  linked: boolean;
}) {
  const [action, setAction] = useState<"password" | "send" | "email">(
    "password",
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(false);
  const isPassword = action === "password";
  function choose(value: typeof action) {
    setError("");
    setNotice("");
    setAction(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || disabled) return;
    const fields = new FormData(event.currentTarget);
    if (
      isPassword &&
      fields.get("newPassword") !== fields.get("confirmation")
    ) {
      setError("The new passwords do not match.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/account/security", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-sat-request": "1",
          "x-sat-account": accountId,
        },
        body: JSON.stringify({
          action,
          password: fields.get("password"),
          ...(isPassword
            ? { newPassword: fields.get("newPassword") }
            : { email: fields.get("email"), code: fields.get("code") }),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "The change could not be confirmed.");
        return;
      }
      if (result.signedOut) {
        window.location.replace("/?entry=login");
        return;
      }
      setAction("email");
      setNotice(
        result.emailDelivery === "local-outbox"
          ? "Code saved in the private local mailbox. Run npm run mail:local to read it."
          : "Check your new inbox for a code. It expires in 15 minutes.",
      );
    } catch {
      setError(
        "We lost the connection. Check your sign-in details before trying again.",
      );
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }

  return (
    <section
      className="card appearance-settings"
      aria-labelledby="security-heading"
    >
      <h3 id="security-heading" tabIndex={-1}>
        Sign-in details
      </h3>
      <p>
        Changing your password or email signs you out on every device. Save your
        work first.
      </p>
      {linked && <p>Disconnect Google before changing your email address.</p>}
      <details
        onToggle={(event) => {
          if (!event.currentTarget.open && !pending.current) {
            event.currentTarget.querySelector("form")?.reset();
            choose("password");
          }
        }}
      >
        <summary>Manage sign-in details</summary>
        <form
          key={isPassword ? "password" : "email"}
          onSubmit={submit}
          aria-busy={busy}
        >
          <fieldset disabled={busy || disabled} className="security-fields">
            <label>
              Change
              <select
                value={isPassword ? "password" : "send"}
                onChange={(event) =>
                  choose(event.target.value === "send" ? "send" : "password")
                }
              >
                <option value="password">Password</option>
                {!linked && <option value="send">Email address</option>}
              </select>
            </label>
            <label>
              Current password
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </label>
            {isPassword ? (
              <>
                <label>
                  New password
                  <input
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    name="confirmation"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    maxLength={128}
                  />
                </label>
              </>
            ) : (
              <>
                <label>
                  New email address
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={180}
                    readOnly={action === "email"}
                  />
                </label>
                {action === "email" && (
                  <>
                    <label>
                      Email change code
                      <input
                        name="code"
                        autoComplete="one-time-code"
                        autoCapitalize="none"
                        required
                        maxLength={16}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => choose("send")}
                    >
                      Change address or request another code
                    </button>
                  </>
                )}
              </>
            )}
            <button className="btn primary" type="submit">
              {busy
                ? "Checking…"
                : isPassword
                  ? "Update password and sign out"
                  : action === "send"
                    ? "Send email change code"
                    : "Verify email and sign out"}
            </button>
          </fieldset>
          {disabled && (
            <p role="status">
              Finish saving or resolve any unsaved changes first.
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {error && <p role="alert">{error}</p>}
        </form>
      </details>
    </section>
  );
}
