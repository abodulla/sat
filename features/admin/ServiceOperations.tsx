"use client";

import { useEffect, useState, useRef, type FormEvent } from "react";
import { ApiError, request } from "@/lib/client/api";
import {
  audiences,
  type guidance,
  monitoring,
  noticeText,
  services,
  updateText,
  type Command,
  type Incident,
  type Report,
  type Service,
} from "@/lib/domain/service-operations";
import styles from "./ServiceOperations.module.css";

const endpoint = "/api/admin/operations";
const date = (at?: string) =>
  at ? new Date(at).toLocaleString("en-US") : "None recorded";
type Save = (command: Command) => void;
type Props = { state: Report; accountId: string; save: Save };
function values(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}
function Reason({
  name = "evidence",
  label,
  value,
}: {
  name?: string;
  label: string;
  value?: string;
}) {
  return (
    <label>
      {label}
      <textarea
        rows={2}
        name={name}
        minLength={12}
        maxLength={300}
        required
        defaultValue={value}
      />
    </label>
  );
}
function ActionPlan({ incident }: { incident?: Incident }) {
  return (
    <>
      <Reason
        name="correction"
        label="Corrective action"
        value={incident?.correction}
      />
      <label>
        Deadline (UTC)
        <input
          type="text"
          placeholder="YYYY-MM-DD"
          pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}"
          maxLength={10}
          name="due"
          required
          defaultValue={incident?.due}
        />
      </label>
    </>
  );
}
function IncidentReport({
  incident: i,
  accountId,
  save,
}: {
  incident: Incident;
  accountId: string;
  save: Save;
}) {
  const target = i.id;
  const approval = i.resolution ? i.recoveryApproval : i.outageApproval;
  const author = i.resolution?.by ?? i.author;
  const owner = accountId === i.owner;
  const overdue =
    !i.resolution && i.due < new Date().toISOString().slice(0, 10);
  return (
    <article className={styles.stack}>
      <h4>
        {monitoring[i.service].label} action report ·{" "}
        {i.resolution ? "Resolved" : overdue ? "Overdue" : "Open"}
      </h4>
      <p>{i.cause}</p>
      <p>
        <strong>Owner</strong>{" "}
        {owner ? "You" : "Administrator " + i.owner.slice(-8)} · Due {i.due} UTC
      </p>
      <p>
        <strong>Corrective action</strong> {i.correction}
      </p>
      {i.recovery && (
        <p>
          <strong>
            Recovery test {i.recovery.passed ? "passed" : "failed"}
          </strong>{" "}
          · {date(i.recovery.at)} · {i.recovery.evidence}
        </p>
      )}
      {i.resolution ? (
        <p>
          <strong>Resolution</strong> {date(i.resolution.at)} ·{" "}
          {i.resolution.evidence}
        </p>
      ) : owner ? (
        <>
          <details>
            <summary>Revise action and retest</summary>
            <form
              onSubmit={(event) =>
                save({ ...values(event), action: "plan", target })
              }
            >
              <ActionPlan incident={i} />
              <button className="btn secondary">Update action</button>
            </form>
          </details>
          {i.recovery?.passed ? (
            <form
              onSubmit={(event) =>
                save({ ...values(event), action: "resolve", target })
              }
            >
              <Reason label="Resolution evidence" />
              <button className="btn primary">Resolve incident</button>
            </form>
          ) : (
            <p>
              Record a passing recovery test below before resolving this
              incident.
            </p>
          )}
        </>
      ) : (
        <form
          onSubmit={(event) =>
            save({ ...values(event), action: "claim", target })
          }
        >
          <Reason name="reason" label="Reason for taking ownership" />
          <button className="btn secondary">Take ownership</button>
        </form>
      )}
      <aside>
        <strong>
          {approval ? "Approved update" : "Private status preview"}
        </strong>
        <p>{updateText(i.service, !!i.resolution)}</p>
        {approval ? (
          <small>Approved {date(approval.at)}</small>
        ) : author === accountId ? (
          <small>Waiting for another administrator to review.</small>
        ) : (
          <button
            className="btn secondary"
            type="button"
            onClick={() => save({ action: "approveStatus", target })}
          >
            Approve status update
          </button>
        )}
      </aside>
    </article>
  );
}
function Monitoring({ state, accountId, save }: Props) {
  const [service, select] = useState<Service>("storage");
  const [passed, setPassed] = useState(false);
  const incident = state.incidents.find((i) => i.service === service);
  const open = incident && !incident.resolution;
  const observe = state.observed[service];
  const check = state.checks[service];
  const info = monitoring[service];
  return (
    <>
      <div className={styles.metrics}>
        {services.map((key) => {
          const last = state.observed[key];
          const active = state.incidents.some(
            (i) => i.service === key && !i.resolution,
          );
          return (
            <button
              key={key}
              type="button"
              aria-pressed={key === service}
              onClick={() => {
                select(key);
                setPassed(false);
              }}
            >
              <strong>{monitoring[key].label}</strong>
              {active
                ? "Open incident"
                : last
                  ? last.passed
                    ? "Last request succeeded"
                    : "Last request failed"
                  : "No request observed"}
            </button>
          );
        })}
      </div>
      <section
        className={styles.stack}
        key={service}
        aria-label={info.label + " monitoring"}
      >
        <h4>
          {info.label} · {info.tasks}
        </h4>
        <p>{info.fallback}</p>
        <p>
          Last successful{" "}
          {service === "storage"
            ? "read"
            : service === "email"
              ? "mail acceptance"
              : "AI response"}{" "}
          · {date(observe?.lastSuccess)}
        </p>
        {observe && !observe.passed && (
          <p role="status">Failed request · {date(observe.at)}</p>
        )}
        <p>Last successful staff check · {date(check?.lastSuccess)}</p>
        {check && (
          <small>
            {check.passed ? "Passed" : "Failed"} · {date(check.at)} ·{" "}
            {check.evidence}
          </small>
        )}
        {incident && (
          <IncidentReport
            incident={incident}
            accountId={accountId}
            save={save}
          />
        )}
        <details>
          <summary>
            {open ? "Record recovery test" : "Record service check"}
          </summary>
          <p>
            {info.test} These records document staff observations. No live test
            request is sent.
          </p>
          <form
            key={state.revision}
            onSubmit={(event) =>
              save({ ...values(event), action: "check", service, passed })
            }
          >
            <label>
              Observed outcome
              <select
                value={passed ? "pass" : "fail"}
                onChange={(e) => setPassed(e.target.value === "pass")}
              >
                <option value="fail">
                  {open ? "Failed" : "Failed · assign incident to me"}
                </option>
                <option value="pass">Passed</option>
              </select>
            </label>
            <Reason label="Test evidence" />
            {!passed && !open && <ActionPlan />}
            <button className="btn primary">
              {!passed && !open ? "Open incident" : "Save test result"}
            </button>
          </form>
        </details>
      </section>
      {state.incidents.length > 0 && (
        <details>
          <summary>Incident history ({state.incidents.length})</summary>
          {state.incidents.map((i) => (
            <article key={i.id}>
              <strong>
                {monitoring[i.service].label} · {date(i.opened)}
              </strong>
              <p>
                {i.cause} · Owner {i.owner.slice(-8)} · Due {i.due} UTC
              </p>
              <p>{i.correction}</p>
              <p>{i.resolution?.evidence ?? "Open"}</p>
            </article>
          ))}
        </details>
      )}
    </>
  );
}
function Communications({ state, accountId, save }: Props) {
  const [audience, choose] = useState<keyof typeof audiences>("student");
  const [topic, select] = useState<keyof typeof guidance>("safety");
  const active = state.notices.filter((n) => !n.withdrawn);
  return (
    <section className={styles.stack} aria-label="Help communications">
      <h3>Help notices</h3>
      <p>
        Only the selected audience can read an approved notice when they open
        Help. Email, push and automated delivery are disabled.
      </p>
      <div className={styles.metrics}>
        <label>
          Audience
          <select
            value={audience}
            onChange={(e) => choose(e.target.value as typeof audience)}
          >
            {Object.entries(audiences).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Topic
          <select
            value={topic}
            onChange={(e) => select(e.target.value as typeof topic)}
          >
            <option value="safety">Account safety</option>
            <option value="access">Sharing access</option>
            <option value="recovery">Save recovery</option>
          </select>
        </label>
      </div>
      <aside>
        <strong>English preview</strong>
        <p>{noticeText({ topic, audience })}</p>
      </aside>
      <button
        type="button"
        className="btn secondary"
        onClick={() =>
          save({ action: "draft", topic, audience, channel: "help" })
        }
      >
        Request notice approval
      </button>
      {!active.length && <small>No pending or approved notices.</small>}
      {active.map((n) => (
        <article key={n.id} className={styles.stack}>
          <strong>
            {n.approval
              ? "Available in Help · " + date(n.approval.at)
              : "Pending review"}
          </strong>
          <p>{noticeText(n)}</p>
          {!n.approval &&
            (n.by === accountId ? (
              <small>Another administrator must approve.</small>
            ) : (
              <button
                type="button"
                className="btn secondary"
                onClick={() => save({ action: "approveNotice", target: n.id })}
              >
                Approve for Help
              </button>
            ))}
          <details>
            <summary>Withdraw notice</summary>
            <form
              onSubmit={(event) =>
                save({ ...values(event), action: "withdraw", target: n.id })
              }
            >
              <Reason label="Withdrawal reason" name="reason" />
              <button className="btn secondary">Confirm withdrawal</button>
            </form>
          </details>
        </article>
      ))}
      <a href="/?view=help#admin-service-status">Open Help manually</a>
    </section>
  );
}
function Recovery({ state, save }: Props) {
  return (
    <>
      <p>
        Restore fictional progress in a disposable store. Reconcile newer saves,
        recheck a later revocation and undo the restore. Sending stays disabled.
        No account or provider backup is touched.
      </p>
      <form
        key={state.revision}
        onSubmit={(event) => {
          event.preventDefault();
          save({ action: "rehearse", isolated: true });
        }}
      >
        <label className={styles.check}>
          <input type="checkbox" required /> Use an isolated recovery store only
        </label>
        <button className="btn primary">Run rollback rehearsal</button>
      </form>
      {!state.rehearsals.length ? (
        <p>No verified rehearsals yet.</p>
      ) : (
        <details open>
          <summary>Verified rehearsals ({state.rehearsals.length})</summary>
          {state.rehearsals.map((r) => (
            <article key={r.at}>
              <strong>Rollback verified · {date(r.at)}</strong>
              <p>
                Attempts restored {r.restored} · Retained {r.retained} ·
                Revocations enforced {r.denied}. Stale rollback rejected.
                Sending disabled.
                {r.elapsedMs !== undefined && ` Verified in ${r.elapsedMs} ms. Duplicate restore rejected.`}
              </p>
            </article>
          ))}
        </details>
      )}
    </>
  );
}
export function ServiceOperations({
  accountId,
  area,
}: {
  accountId: string;
  area: "services" | "recovery";
}) {
  const [state, set] = useState<Report>();
  const [busy, setBusy] = useState(true);
  const [error, fail] = useState("");
  const [saved, confirm] = useState("");
  const [revision, reload] = useState(0);
  const retry = useRef<Command | null>(null);
  useEffect(() => {
    let active = true;
    setBusy(true);
    fail("");
    confirm("");
    retry.current = null;
    void request<Report>(endpoint, "GET", undefined, {
      accountId,
      timeoutMs: 20000,
    })
      .then((value) => {
        if (active) set(value);
      })
      .catch((error) => {
        if (active) {
          set(undefined);
          fail(error.message);
        }
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [accountId, revision]);
  async function save(command: Command) {
    if (busy || !state) return;
    const full = {
      id: crypto.randomUUID(),
      revision: state.revision,
      ...command,
    };
    setBusy(true);
    fail("");
    confirm("");
    retry.current = null;
    try {
      set(
        await request<Report>(endpoint, "POST", full, {
          accountId,
          timeoutMs: 25000,
        }),
      );
      confirm("Saved. The record is up to date.");
    } catch (error) {
      if (error instanceof ApiError && [401, 403, 409].includes(error.status))
        set(undefined);
      else if (!(error instanceof ApiError) || error.status >= 500)
        retry.current = full;
      fail(
        error instanceof Error ? error.message : "Could not save the record.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={"card " + styles.panel}
      aria-label={
        area === "services" ? "Service monitoring" : "Isolated recovery"
      }
    >
      <div className={styles.heading}>
        <h3>
          {area === "services" ? "Service monitoring" : "Isolated recovery"}
        </h3>
        <button
          type="button"
          disabled={busy}
          className="btn secondary small"
          onClick={() => reload((r) => r + 1)}
        >
          Reload records
        </button>
      </div>
      {error && (
        <div role="alert" className="dash-warning">
          {error}{" "}
          {retry.current && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => retry.current && save(retry.current)}
            >
              Retry save
            </button>
          )}
        </div>
      )}
      <span role="status">{busy ? "Checking records…" : saved}</span>
      {state && (
        <fieldset disabled={busy}>
          {area === "recovery" ? (
            <Recovery state={state} accountId={accountId} save={save} />
          ) : (
            <>
              <small>
                Keep private notes in English, 12–300 characters. Omit personal
                details, credentials and links.
              </small>
              <Monitoring state={state} accountId={accountId} save={save} />
              <Communications state={state} accountId={accountId} save={save} />
            </>
          )}
        </fieldset>
      )}
    </section>
  );
}
