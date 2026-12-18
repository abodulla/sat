"use client";
import { useScopedResource } from "@/features/connections/useScopedResource";

export function InternalInvitation({
  accountId,
  target,
  primary,
}: {
  accountId: string;
  target: string;
  primary: boolean;
}) {
  const { value, busy, error, update } = useScopedResource<{
    id: string | null;
    mine: boolean;
    active: boolean;
    expires?: number;
  }>(
    accountId,
    "/api/admin/staff-invitations?target=" + encodeURIComponent(target),
  );
  const withdraw = value?.mine && value.active;
  return (
    <details className="card">
      <summary>Internal administrator invitation</summary>
      <p>
        A second administrator nominates a verified account. The candidate
        accepts in Settings within 48 hours. The primary administrator reviews
        the request after authenticator setup. Nominations grant no permissions
        and send no email.
      </p>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button
            className="btn ghost"
            type="button"
            onClick={() => void update()}
          >
            Refresh
          </button>
        </p>
      ) : !value ? (
        <p role="status">Loading…</p>
      ) : (
        <>
          <p role="status">
            {value.active && value.expires
              ? "Invitation expires " +
                new Date(value.expires).toLocaleString("en-US")
              : "No active invitation."}
          </p>
          {!primary && (!value.active || value.mine) && (
            <button
              className="btn secondary"
              disabled={busy}
              type="button"
              onClick={() => {
                if (
                  confirm(
                    withdraw
                      ? "Withdraw this nomination and any pending review?"
                      : "Nominate this account for administrator access?",
                  )
                )
                  void update({
                    action: withdraw ? "withdraw" : "nominate",
                    expected: value.id,
                  });
              }}
            >
              {withdraw ? "Withdraw nomination" : "Nominate administrator"}
            </button>
          )}
        </>
      )}
    </details>
  );
}
