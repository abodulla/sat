"use client";
import { focusBriefingTarget } from "@/features/admin/briefing-target";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client/api";
import { fileDownload } from "@/lib/client/download";
import { displayDateTime } from "@/lib/client/format";
import { useScopedResource } from "@/features/connections/useScopedResource";
import {
  responsibilities,
  type CoverageView,
  type Scope,
} from "@/lib/domain/administrative-duties";
import {
  GrantDates,
  readDates,
  Review,
  timing,
  useDeadlines,
} from "./PermissionPanel";
import styles from "./Permissions.module.css";

const url = "/api/administrative-duties";
export function AdministrativeDuties({
  accountId,
  admin,
}: {
  accountId: string;
  admin: boolean;
}) {
  const { value, error, busy, update } = useScopedResource<CoverageView>(
    accountId,
    url,
  );
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);
  const grants = value?.grants ?? [];
  const now = useDeadlines(
    value?.serverTime,
    grants.flatMap((g) => [g, { expiresAt: g.previewUntil }]),
    update,
    !!value?.work.triage || !!value?.work.reports,
  );
  const live = grants.filter(
    (g) => g.expiresAt > now && (g.previewUntil ?? Infinity) > now,
  );
  const allowed = (scope: Scope) =>
    admin
      ? value?.work[scope]
      : live.find(
          (g) => g.id === value?.work[scope] && g.scopes.includes(scope),
        )?.id;
  const reports = allowed("reports");
  const current = useRef<string | undefined>(undefined);
  useEffect(() => {
    current.current = reports;
    return () => {
      current.current = undefined;
    };
  }, [reports]);
  async function download() {
    if (!reports || exporting) return;
    setExporting(true);
    setNotice("");
    try {
      const result = await request<{ csv: string }>(
        url,
        "POST",
        { action: "export", grantId: reports },
        { accountId, timeoutMs: 12000 },
      );
      if (current.current === reports && !document.hidden)
        fileDownload("case-counts.csv", result.csv, "text/csv");
    } catch (e) {
      setNotice((e as Error).message);
      void update();
    } finally {
      setExporting(false);
    }
  }
  async function save(input: object) {
    setNotice("");
    const ok = await update(input);
    if (ok) setNotice("Coverage updated.");
    return ok;
  }
  if (!admin && !live.length && !error) return null;
  return (
    <section
      aria-label="Administrative coverage"
      className={"card " + styles.panel}
    >
      <h3>Administrative coverage</h3>
      {error ? <p role="alert">{error}</p> : <p role="status">{notice}</p>}
      <button
        className="btn secondary small"
        disabled={busy}
        onClick={() => void update()}
      >
        Refresh coverage
      </button>
      {value?.manager && (
        <>
          <p>
            Assign individual duties to a verified instructor. Their existing
            role stays the same. Only the primary administrator can grant
            access. Reviews appear seven days in advance or on activation for
            shorter assignments.
          </p>
          <details>
            <summary>Delegate administrative duties</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void save({
                  action: "preview",
                  email: form.get("email"),
                  reason: form.get("reason"),
                  scopes: form.getAll("scope"),
                  ...readDates(form),
                });
              }}
            >
              <label className="field">
                Instructor email for coverage
                <input name="email" required type="email" maxLength={180} />
              </label>
              <fieldset>
                <legend>Responsibilities</legend>
                {Object.entries(responsibilities).map(([key, text]) => (
                  <label className="checkline" key={key}>
                    <input type="checkbox" name="scope" value={key} />
                    {text}
                  </label>
                ))}
              </fieldset>
              <GrantDates temporary />
              <label className="field">
                Coverage reason
                <input required name="reason" minLength={5} maxLength={240} />
              </label>
              <button className="btn secondary small" disabled={busy}>
                Preview coverage
              </button>
            </form>
          </details>
        </>
      )}
      {live.map((g) =>
        g.previewUntil ? (
          <article className={styles.note} key={g.id} ref={node=>focusBriefingTarget(node,"duty:"+g.id)}>
            <strong>Unconfirmed · {g.recipient}</strong>
            <p>
              {timing(g)} · {g.reason}
            </p>
            {g.scopes.map((s) => (
              <p key={s}>{responsibilities[s]}</p>
            ))}
            <div className={styles.row}>
              <button
                className="btn primary small"
                disabled={busy}
                onClick={() =>
                  void save({
                    action: "confirm",
                    grantId: g.id,
                    confirmed: true,
                  })
                }
              >
                Confirm coverage
              </button>
              <button
                className="btn secondary small"
                disabled={busy}
                onClick={() => void save({ action: "withdraw", grantId: g.id })}
              >
                Withdraw preview
              </button>
            </div>
          </article>
        ) : value?.manager ? (
          <div key={g.id} ref={node=>focusBriefingTarget(node,"duty:"+g.id)}>
            <Review
              now={now}
              save={save}
              busy={busy}
              grant={{
                ...g,
                roomId: "administration",
                roomName: "Case desk",
                kind: "Administration",
                accepted: true,
              }}
            />
            <p>{g.reason}</p>
          </div>
        ) : (
          <article key={g.id} className={styles.block}>
            <strong>{g.scopes.join(", ")}</strong>
            <p>{timing(g)}</p>
          </article>
        ),
      )}
      {reports && (
        <button
          className="btn secondary small"
          disabled={busy || exporting}
          onClick={() => void download()}
        >
          Download case counts
        </button>
      )}
      {allowed("triage") && (
        <details>
          <summary>Open case priorities ({value?.queue?.length ?? 0})</summary>
          {value?.queue?.map((item) => (
            <form
              key={item.id + item.version}
              className={styles.block}
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                void save({
                  action: "prioritize",
                  grantId: allowed("triage"),
                  id: item.id,
                  version: item.version,
                  priority: form.get("priority"),
                  reason: form.get("reason"),
                });
              }}
            >
              <strong>
                {item.kind} · {item.id.slice(0, 8)}
              </strong>
              <p>{displayDateTime(item.createdAt)}</p>
              <div className={styles.grid}>
                <label className="field">
                  Priority
                  <select name="priority" defaultValue={item.priority}>
                    <option>Normal</option>
                    <option>High</option>
                  </select>
                </label>
                <label className="field">
                  Priority reason
                  <input required name="reason" minLength={5} maxLength={240} />
                </label>
                <button className="btn secondary small" disabled={busy}>
                  Save priority
                </button>
              </div>
            </form>
          ))}
        </details>
      )}
    </section>
  );
}
