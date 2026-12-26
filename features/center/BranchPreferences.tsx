"use client";
import { useState } from "react";
import { useScopedResource } from "@/features/connections/useScopedResource";

export function useBranchPreferences(accountId: string) {
  return useScopedResource<{
    branches: { name: string; id: string; horizon: number; revision: string }[];
  }>(accountId, "/api/center/updates?preferences=1");
}

export function BranchPreferences({ accountId }: { accountId: string }) {
  const { value, busy, error, update } = useBranchPreferences(accountId);
  const [branch, choose] = useState("");
  const [saved, setSaved] = useState("");
  const selected = value?.branches.find((b) => b.id === branch);
  return (
    <section className="card family-insight">
      <h3>Branch planning</h3>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            type="button"
            className="btn secondary"
            onClick={() => void update()}
          >
            Reload branches
          </button>
        </p>
      )}
      {value &&
        (value.branches.length ? (
          <>
            <label className="field">
              Active branch
              <select
                value={branch}
                disabled={busy}
                onChange={(e) => {
                  choose(e.target.value);
                  setSaved("");
                }}
              >
                <option value="">Select a branch</option>
                {value.branches.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            {selected && (
              <form
                key={selected.id + selected.revision}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const horizon = Number(
                    new FormData(e.currentTarget).get("horizon"),
                  );
                  setSaved("");
                  if (
                    await update({
                      branchId: selected.id,
                      revision: selected.revision,
                      horizon,
                    })
                  )
                    setSaved(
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
                <p role="status">{saved}</p>
              </form>
            )}
          </>
        ) : (
          <p>Create a branch in Center Calendar to set a planning period.</p>
        ))}
    </section>
  );
}
