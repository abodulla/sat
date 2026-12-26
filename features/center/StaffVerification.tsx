"use client";
import { useScopedResource } from "@/features/connections/useScopedResource";
import type { ConsentLink } from "@/features/connections/types";
import type { Ownership } from "@/lib/domain/branch-review";

type Row = Omit<Ownership, "history"> & {
  staffId: string;
  name: string;
  history: { action: string; text: string; at: string }[];
};
export function StaffVerification({
  accountId,
  target,
  links = [],
}: {
  accountId: string;
  target?: string;
  links?: ConsentLink[];
}) {
  const { value, error, busy, update } = useScopedResource<{ staff: Row[] }>(
    accountId,
    "/api/center/review?staff=1&target=" + (target ?? accountId),
  );
  const people = target
    ? (value?.staff ?? [])
    : links.map((l) => ({ staffId: l.id, name: l.name ?? l.email }));
  return (
    <details className="card family-insight">
      <summary>Named staff verification</summary>
      <p>
        Review connected staff separately. Verification grants no access to
        classrooms, reports or learners.
      </p>
      {error && (
        <p role="alert">
          {error}{" "}
          <button type="button" onClick={() => void update()}>
            Refresh
          </button>
        </p>
      )}
      {value && !people.length && (
        <p>No connected staff awaiting verification.</p>
      )}
      {value &&
        people.map(({ staffId, name }) => {
          const row = value.staff.find((s) => s.staffId === staffId);
          const actions = target
            ? row?.status === "verified"
              ? ["revoke"]
              : row?.status === "pending"
                ? ["approve", "correct", "reject"]
                : []
            : row?.status === "verified" || row?.status === "pending"
              ? []
              : row?.status === "rejected"
                ? ["submit", "appeal"]
                : ["submit"];
          return (
            <section key={staffId} style={{ overflowWrap: "anywhere" }}>
              <h4>
                {name} · {staffId.slice(0, 8)} · {row?.status ?? "Unverified"}
              </h4>
              {row?.history.map(({ action, text, at }) => (
                <p key={at}>
                  {action} · {text}
                </p>
              ))}
              {!!actions.length && (
                <form
                  key={row?.revision ?? "initial"}
                  className="field"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void update({
                      staffId,
                      expected: row?.revision ?? "initial",
                      action: data.get("action"),
                      text: data.get("text"),
                      confirmed: data.has("confirmed"),
                    });
                  }}
                >
                  <label>
                    Staff review action
                    <select name="action">
                      {actions.map((a) => (
                        <option value={a} key={a}>
                          {a === "correct"
                            ? "Request corrections"
                            : a[0].toUpperCase() + a.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {target ? "Decision reason" : "Staff evidence reference"}
                    <input
                      required
                      minLength={10}
                      maxLength={600}
                      name="text"
                    />
                  </label>
                  <label>
                    <input required type="checkbox" name="confirmed" /> I
                    checked that this evidence relates to {name}.
                  </label>
                  <button
                    type="submit"
                    className="btn secondary small"
                    disabled={busy}
                  >
                    Record staff review
                  </button>
                </form>
              )}
            </section>
          );
        })}
    </details>
  );
}
