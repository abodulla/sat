"use client";
import { useState, useRef } from "react";
import { request } from "@/lib/client/api";
import { displayDateTime } from "@/lib/client/format";
import { DateInput } from "@/components/molecules/DateInput";
import { filterHistory, type PermissionEvent } from "@/lib/domain/permissions";
import styles from "@/features/permissions/Permissions.module.css";

export function RolePreview({ accountId }: { accountId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, set] = useState("");
  const [error, report] = useState("");
  const [busy, wait] = useState(false);
  async function open() {
    report("");
    wait(true);
    try {
      const data = await request<{ document: string }>(
        "/api/admin/preview",
        "GET",
        undefined,
        { accountId },
      );
      set(data.document);
      dialog.current?.showModal();
    } catch (e) {
      report((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className={"card " + styles.panel}>
      <h3>Fictional role preview</h3>
      <p>
        Inspect navigation, example records and temporary responsibilities
        without opening a real account.
      </p>
      <button
        className="btn secondary"
        disabled={busy}
        onClick={() => void open()}
      >
        Preview roles
      </button>
      {error && <p role="alert">{error}</p>}
      <dialog
        className={styles.preview}
        aria-label="Fictional role preview"
        ref={dialog}
        onClose={() => set("")}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className={styles.row}>
          <strong>Preview mode · Fictional records only</strong>
          <button
            className="btn primary small"
            onClick={() => dialog.current?.close()}
          >
            Exit preview
          </button>
        </div>
        {source && (
          <iframe
            title="Fictional workspaces"
            sandbox=""
            referrerPolicy="no-referrer"
            srcDoc={source}
          />
        )}
      </dialog>
    </section>
  );
}
const empty = { actor: "", record: "", reason: "", date: "", outcome: "" };
export function PermissionHistory({ events }: { events: PermissionEvent[] }) {
  const [filters, set] = useState(empty);
  const [limit, more] = useState(15);
  const change = (key: keyof typeof empty, value: string) => {
    set({ ...filters, [key]: value });
    more(15);
  };
  const matches = filterHistory(events, filters);
  return (
    <section className={"card " + styles.panel}>
      <h3>Security and audit history</h3>
      <p className={styles.note}>
        Partial history. Includes recent connection decisions, up to 300 events
        per class for the 50 newest indexed classrooms, 500 recent administrative coverage events and recent account decisions. Earlier or unindexed records may be missing.
      </p>
      <div className={styles.grid}>
        {(["actor", "record", "reason"] as const).map((k) => (
          <label key={k} className="field">
            {
              {
                actor: "Actor reference",
                record: "Affected record",
                reason: "Reason",
              }[k]
            }
            <input
              value={filters[k]}
              onChange={(e) => change(k, e.target.value)}
            />
          </label>
        ))}
        <label className="field">
          Date (UTC)
          <DateInput value={filters.date} onChange={(v) => change("date", v)} />
        </label>
        <label className="field">
          Result
          <select
            value={filters.outcome}
            onChange={(e) => change("outcome", e.target.value)}
          >
            <option value="">All results</option>
            {[...new Set(events.map((e) => e.outcome))].sort().map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      </div>
      <div className={styles.row}>
        <button className="btn secondary small" onClick={() => set(empty)}>
          Clear filters
        </button>
        <span role="status">{matches.length} matching events</span>
      </div>
      {matches.slice(0, limit).map((event) => (
        <article className={styles.block} key={event.id}>
          <strong>
            {event.action} · {event.outcome}{event.detail && " · "+event.detail}
          </strong>
          <p>
            {event.record} · {event.reason}
          </p>
          <small>
            Actor {event.actor} ·{" "}
            {displayDateTime(event.at, { timeZone: "UTC" })} UTC
          </small>
        </article>
      ))}
      {matches.length > limit && (
        <button
          className="btn secondary small"
          onClick={() => more(limit + 15)}
        >
          Show more events
        </button>
      )}
    </section>
  );
}
