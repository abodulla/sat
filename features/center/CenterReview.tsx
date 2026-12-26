"use client";
import { StaffVerification } from "./StaffVerification";
import {BranchOwnership} from "./BranchOwnership";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { request } from "@/lib/client/api";
import type { CenterReviewView } from "@/lib/domain/center-review";

const labels = {
  existing: "Existing access",
  approved: "Approved",
  pending: "Pending review",
  rejected: "Changes requested",
  suspended: "Suspended",
};
const fields = {
  organization: "Branch or campus",
  coordinator: "Responsible staff member",
  documentation: "Registration or accreditation document title",
  preference: "Operating hours and format",
};
type Props = {
  accountId: string;
  target?: string;
  children?: ReactNode;
  logout?: () => void;
};
export function CenterGate({
  accountId,
  children,
  logout,
}: {
  accountId?: string | null;
  children: ReactNode;
  logout: () => void;
}) {
  return accountId ? (
    <RecordReview accountId={accountId} key={accountId} logout={logout}>
      {children}
    </RecordReview>
  ) : (
    <>{children}</>
  );
}
export function CenterReview({
  accountId,
  target,
}: {
  accountId: string;
  target: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <details
      onToggle={(e) => setOpen(e.currentTarget.open)}
      style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}
    >
      <summary>Verify center</summary>
      {open && <BranchOwnership accountId={accountId} target={target}/> }
      {open && (
        <RecordReview
          key={accountId + target}
          accountId={accountId}
          target={target}
        />
      )}
    </details>
  );
}
function RecordReview({ accountId, children, target, logout }: Props) {
  const [record, setRecord] = useState<CenterReviewView>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const sync = useCallback(
    async (body?: object) => {
      const current = ++seq.current;
      setBusy(true);
      setError("");
      try {
        const reply = await request<CenterReviewView>(
          "/api/center/review" +
            (target ? "?target=" + encodeURIComponent(target) : ""),
          body ? "POST" : "GET",
          body,
          { accountId, timeoutMs: 12000 },
        );
        if (current === seq.current) setRecord(reply);
      } catch (err) {
        if (current === seq.current) setError((err as Error).message);
      } finally {
        if (current === seq.current) setBusy(false);
      }
    },
    [accountId, target],
  );
  useEffect(() => {
    void sync();
  }, [sync]);
  const allowed =
    record?.status === "approved" || record?.status === "existing";
  if (!target && allowed) return <>{children}</>;
  const panel = (
    <section
      className="card"
      style={{ overflowWrap: "anywhere", marginBlock: 12 }}
    >
      <h3>Learning center verification</h3>
      {target && allowed && <StaffVerification accountId={accountId} target={target} />}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating…</p>}
      {record && (
        <>
          <p role="status">
            <strong>{labels[record.status]}</strong> ·{" "}
            {new Date(record.at).toLocaleDateString("en-US")}
          </p>
          {record.disputed && <p>Disputed decision. A different administrator must review this submission.</p>}
          {record.note && <p dir="auto">{record.note}</p>}
          {target ? (
            <form
              key={record.revision}
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                void sync({
                  action: form.get("decision"),
                  note: form.get("note"),
                  confirmed: form.has("confirmed"),
                  expected: record.revision,
                });
              }}
            >
              <dl>
                {Object.entries(fields).map(([key, title]) => (
                  <div key={key}>
                    <dt>{title}</dt>
                    <dd dir="auto">
                      {record.details[key as keyof typeof fields] || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
              {record.history?.length ? (
                <details>
                  <summary>Review history</summary>
                  <ul>
                    {record.history.map((entry) => (
                      <li key={entry.at}>
                        {labels[entry.status]} · {new Date(entry.at).toLocaleString("en-US")} · {entry.actor} · {entry.note || entry.evidence}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <label className="field">
                Decision
                <select required name="decision" defaultValue="">
                  <option value="">Choose decision</option>
                  {record.status !== "approved" && record.status !== "rejected" && (
                    <option
                      value="approved"
                      disabled={
                        !record.details.documentation ||
                        !record.details.coordinator
                      }
                    >
                      Approve center
                    </option>
                  )}
                  {record.status === "pending" && (
                    <option value="rejected">Request changes</option>
                  )}
                  {allowed && <option value="suspended">Suspend access</option>}
                </select>
              </label>
              <label className="field">
                Decision note visible to center
                <input name="note" required minLength={5} maxLength={240} />
              </label>
              <label>
                <input name="confirmed" type="checkbox" required /> I
                independently reviewed the evidence and confirmed this decision.
              </label>
              <button type="submit" className="btn primary" disabled={busy}>
                Record decision
              </button>
            </form>
          ) : record.status === "suspended" ? (
            <p>Only an administrator can restore access.</p>
          ) : record.submitted ? (
            <p>Your submission is under review. Refresh to check for a decision.</p>
          ) : (
            <form
              className="form-grid"
              key={record.revision}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void sync({
                  ...Object.fromEntries(form),
                  action: "submit",
                  dispute: form.has("dispute"),
                  expected: record.revision,
                });
              }}
            >
              <p className="full">
                An administrator must review your center before classrooms open.
                Provide a document title only. Exclude personal ID numbers and
                student data.
              </p>
              {Object.entries(fields).map(([key, title]) => (
                <label key={key} className="field">
                  {title}
                  <input
                    name={key}
                    maxLength={100}
                    required={key === "documentation" || key === "coordinator"}
                    defaultValue={record.details[key as keyof typeof fields]}
                  />
                </label>
              ))}
              {record.status==="rejected" && <label className="checkline">
                <input type="checkbox" name="dispute"/> Dispute the decision and request another administrator
              </label>}
              <button className="btn primary" disabled={busy}>
                Submit center details for review
              </button>
            </form>
          )}
        </>
      )}
      <button
        type="button"
        className="btn secondary"
        disabled={busy}
        onClick={() => void sync()}
      >
        Refresh center status
      </button>
      {logout && (
        <button type="button" className="btn ghost" onClick={logout}>
          Sign out
        </button>
      )}
    </section>
  );
  return target ? (
    panel
  ) : (
    <main style={{ maxWidth: 760, margin: "auto", padding: 16 }}>{panel}</main>
  );
}
