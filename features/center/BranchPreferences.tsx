"use client";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { ConsentResponse } from "@/features/connections/types";
import { displayDateTime } from "@/lib/client/format";

type PlanningBranch = {
  name: string;
  id: string;
  horizon?: number;
  revision: string;
  centerId?: string;
  centerName?: string;
  accepted?: boolean;
  expiresAt?: number;
  editors?: { staffId: string; accepted: boolean; expiresAt: number }[];
};
const key = (b: PlanningBranch) =>
  b.centerId ? b.centerId + "/" + b.id : b.id;
export function useBranchPreferences(accountId: string) {
  return useScopedResource<{ branches: PlanningBranch[] }>(
    accountId,
    "/api/center/updates?preferences=1",
  );
}

function Editors({
  accountId,
  branch,
  busy,
  change,
}: {
  accountId: string;
  branch: PlanningBranch;
  busy: boolean;
  change: (details: object, message: string) => Promise<void>;
}) {
  const { value, error, update } = useScopedResource<ConsentResponse>(
    accountId,
    "/api/consent-links?kind=center",
  );
  const connected = value?.links.filter((l) => l.status === "approved");
  return (
    <details>
      <summary>Branch planning permissions</summary>
      <p>
        Invite a connected instructor to edit this branch’s planning period.
        They must accept before editing. This grants no classroom or staff
        access.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => void update()}>
            Retry instructors
          </button>
        </p>
      )}
      {connected && (
        <>
          {branch.editors?.map((e) => {
            const person = connected.find((l) => l.id === e.staffId);
            return (
              <p key={e.staffId}>
                {person?.name ?? person?.email ?? "Former connection"} ·{" "}
                {!person || e.expiresAt <= Date.now()
                  ? "Inactive"
                  : e.accepted
                    ? "Accepted"
                    : "Pending"}{" "}
                · Expires {displayDateTime(e.expiresAt)}{" "}
                <button
                  className="btn secondary"
                  disabled={busy}
                  type="button"
                  onClick={() =>
                    void change(
                      { action: "revoke", staffId: e.staffId },
                      "Planning access revoked.",
                    )
                  }
                >
                  Revoke planning access
                </button>
              </p>
            );
          })}
          {connected.length ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                void change(
                  {
                    action: "grant",
                    staffId: data.get("staffId"),
                    expiresAt: Date.now() + Number(data.get("days")) * 86400000,
                  },
                  "Planning invitation saved. The instructor can accept it in Settings.",
                );
              }}
            >
              <label className="field">
                Planning editor
                <select required name="staffId" disabled={busy} defaultValue="">
                  <option value="">Choose an instructor</option>
                  {connected.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name || l.email} · {l.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Access duration
                <select name="days" disabled={busy}>
                  {[1, 7, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "day" : "days"}
                    </option>
                  ))}
                </select>
              </label>
              <p>
                A new invitation replaces this instructor’s current planning
                access here.
              </p>
              <button className="btn secondary" disabled={busy}>
                Invite planning editor
              </button>
            </form>
          ) : (
            <p>No connected instructors.</p>
          )}
        </>
      )}
    </details>
  );
}

export function BranchPreferences({
  accountId,
  delegated = false,
}: {
  accountId: string;
  delegated?: boolean;
}) {
  const { value, busy, error, update } = useBranchPreferences(accountId);
  const [branch, choose] = useState("");
  const [saved, setSaved] = useState("");
  const selected = value?.branches.find((b) => key(b) === branch);
  async function change(details: object, message: string) {
    if (!selected) return;
    setSaved("");
    if (
      await update({
        ...details,
        centerId: selected.centerId,
        branchId: selected.id,
        revision: selected.revision,
      })
    )
      setSaved(message);
  }
  if (delegated && value && !value.branches.length && !saved) return null;
  return (
    <section
      className="card family-insight"
      style={{ overflowWrap: "anywhere" }}
    >
      <h3>Branch planning</h3>
      {error ? (
        <p role="alert">
          {error}{" "}
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              setSaved("");
              void update();
            }}
          >
            Reload branches
          </button>
        </p>
      ) : !value ? (
        <p role="status">Checking planning access…</p>
      ) : (
        <>
          {value.branches.length ? (
            <>
              <label className="field">
                Active branch
                <select
                  value={selected ? branch : ""}
                  disabled={busy}
                  onChange={(e) => {
                    choose(e.target.value);
                    setSaved("");
                  }}
                >
                  <option value="">Select a branch</option>
                  {value.branches.map((b) => (
                    <option value={key(b)} key={key(b)}>
                      {b.centerName ? b.centerName + " · " : ""}
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              {selected && (
                <div key={key(selected) + selected.revision}>
                  {selected.expiresAt && (
                    <p>
                      Planning period only · Expires{" "}
                      {displayDateTime(selected.expiresAt)}
                    </p>
                  )}
                  {selected.accepted === false ? (
                    <button
                      className="btn primary"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void change(
                          { action: "accept" },
                          "Planning access accepted.",
                        )
                      }
                    >
                      Accept planning access
                    </button>
                  ) : (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const horizon = Number(
                          new FormData(e.currentTarget).get("horizon"),
                        );
                        void change(
                          { horizon },
                          "Planning period saved for " + selected.name + ".",
                        );
                      }}
                    >
                      <label className="field">
                        Upcoming events on the branch overview
                        <select
                          name="horizon"
                          defaultValue={selected.horizon}
                          disabled={busy}
                        >
                          {[7, 14, 30].map((n) => (
                            <option value={n} key={n}>
                              Next {n} days
                            </option>
                          ))}
                        </select>
                      </label>
                      <button className="btn primary" disabled={busy}>
                        Save branch preference
                      </button>
                    </form>
                  )}
                  {delegated ? (
                    <button
                      type="button"
                      className="btn secondary"
                      disabled={busy}
                      onClick={() =>
                        void change(
                          { action: "decline" },
                          "Planning access ended.",
                        )
                      }
                    >
                      {selected.accepted
                        ? "End planning access"
                        : "Decline planning access"}
                    </button>
                  ) : (
                    <Editors
                      accountId={accountId}
                      branch={selected}
                      busy={busy}
                      change={change}
                    />
                  )}
                </div>
              )}
            </>
          ) : (
            !delegated && (
              <p>
                Create a branch in Center Calendar to set a planning period.
              </p>
            )
          )}
          <p role="status">{saved}</p>
        </>
      )}
    </section>
  );
}
