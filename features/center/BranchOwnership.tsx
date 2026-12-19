"use client";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { BranchView } from "@/lib/domain/branch-review";
import { displayDateTime } from "@/lib/client/format";

export function BranchOwnership({
  accountId,
  target,
  branchId,
}: {
  accountId: string;
  target?: string;
  branchId?: string;
}) {
  const { value, busy, error, update } = useScopedResource<{
    branches: BranchView[];
  }>(
    accountId,
    "/api/center/review?branches=1&target=" + (target ?? accountId),
  );
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void update();
      }}
    >
      <summary>Branch ownership review</summary>
      <p>
        Verification covers the named site only. Classroom duties require
        separate instructor approval.
      </p>
      {error && <p role="alert">{error}</p>}
      {value && !value.branches.length && <p>No branches registered.</p>}
      {value?.branches
        .filter((b) => !branchId || branchId === b.id)
        .map((b) => {
          const review = b.ownership;
          const actions = target
            ? review?.status === "verified"
              ? ["revoke"]
              : review?.status === "pending"
                ? ["approve", "correct", "reject"]
                : []
            : review?.status === "verified" || review?.status === "pending"
              ? []
              : review?.status === "rejected"
                ? ["submit", "appeal"]
                : ["submit"];
          return (
            <section key={b.id} style={{ overflowWrap: "anywhere" }}>
              <h4>
                {b.name} · {b.location} · {review?.status ?? "Unverified"}
              </h4>
              {review?.history.map((h, index) => (
                <p key={index}>
                  {displayDateTime(h.at)} · {h.action}{" "}
                  {h.actor && " · " + h.actor.slice(0, 8)}
                  <br />
                  {h.text}
                </p>
              ))}
              {!!actions.length && (
                <form
                  key={review?.revision}
                  className="field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void update({
                      branchId: b.id,
                      expected: review?.revision ?? "initial",
                      action: data.get("action"),
                      text: data.get("text"),
                      confirmed: data.has("confirmed"),
                    });
                  }}
                >
                  <label>
                    {target ? "Decision" : "Request"}
                    <select name="action">
                      {actions.map((a) => (
                        <option key={a} value={a}>
                          {a === "correct"
                            ? "Request corrections"
                            : a === "submit"
                              ? "Submit evidence"
                              : a[0].toUpperCase() + a.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {target
                      ? "Decision and reason"
                      : "Ownership evidence, document reference or appeal grounds"}
                    <input
                      name="text"
                      minLength={10}
                      maxLength={600}
                      required
                    />
                  </label>
                  <label className="checkline">
                    <input type="checkbox" name="confirmed" required />
                    {target
                      ? "I checked the evidence for this branch."
                      : "I confirm this evidence relates to this branch."}
                  </label>
                  <button className="btn secondary small" disabled={busy}>
                    Record {target ? "decision" : "request"}
                  </button>
                </form>
              )}
            </section>
          );
        })}
    </details>
  );
}
