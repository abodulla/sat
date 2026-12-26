"use client";
import { useState } from "react";
import { request } from "@/lib/client/api";
import { displayDateTime } from "@/lib/client/format";
import type { Briefing, BriefingItem } from "@/lib/domain/admin-briefing";
import type { Page } from "@/features/studio/model";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { setBriefingTarget } from "./briefing-target";
import styles from "./DecisionDesk.module.css";

const url = "/api/admin/briefing";
export function DailyBriefing({
  accountId,
  ai,
  navigate,
}: {
  accountId: string;
  ai: boolean;
  navigate: (page: Page) => void;
}) {
  const { value, error, update } = useScopedResource<Briefing>(accountId, url);
  const [checking, check] = useState(false);
  const [message, notify] = useState("");
  const [filter, select] = useState("All");
  const items = value?.items ?? [];
  const overdue = (i: BriefingItem) =>
    i.due !== null && i.due < Date.parse(value!.generatedAt);
  const visible = items.filter(
    (i) =>
      filter === "All" ||
      i.category === filter ||
      (filter === "Overdue" && overdue(i)),
  );
  async function open(row: BriefingItem) {
    check(true);
    notify("");
    try {
      const report = await request<Briefing>(url, "GET", undefined, {
        accountId,
        timeoutMs: 15000,
      });
      const current = report.items.find((i) => i.id === row.id);
      if (
        !current ||
        row.owner !== current.owner ||
        row.status !== current.status ||
        row.action !== current.action
      ) {
        notify("This item has changed. Check the updated queue.");
        await update();
        return;
      }
      setBriefingTarget(accountId, current);
      navigate(current.page);
    } catch (e) {
      notify((e as Error).message);
      await update();
    } finally {
      check(false);
    }
  }
  return (
    <section
      className={`card ${styles.panel}`}
      aria-label="Daily owner briefing"
    >
      <div className={styles.heading}>
        <div>
          <h3>Daily owner briefing</h3>
          {value && (
            <small className="muted">
              Checked {displayDateTime(value.generatedAt)}
            </small>
          )}
        </div>
        <button
          className="btn ghost small"
          type="button"
          disabled={checking}
          onClick={() => {
            notify("");
            void update();
          }}
        >
          Refresh briefing
        </button>
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !value ? (
        <p role="status">Checking live queues…</p>
      ) : (
        <>
          {ai && items.length > 0 && (
            <p>
              Start with {items[0].title}. {items.filter(overdue).length}{" "}
              overdue · {items.filter((i) => i.category === "Approval").length}{" "}
              staff applications ·{" "}
              {items.filter((i) => i.category === "Service").length} service
              alerts. This summary uses your current queues. Configuration
              checks cannot confirm live delivery.
            </p>
          )}
          <div className={styles.filters} aria-label="Show queue" role="group">
            {[
              "All",
              "Overdue",
              "Approval",
              "Case",
              "Academic",
              "Responsibility",
              "Service",
            ].map((k) => (
              <button
                type="button"
                className="btn ghost small"
                key={k}
                aria-pressed={filter === k}
                onClick={() => select(k)}
              >
                {k}
              </button>
            ))}
          </div>
          {message && <p role="status">{message}</p>}
          {!visible.length ? (
            <p>No outstanding items in this view.</p>
          ) : (
            <ul className={styles.list}>
              {visible.map((item) => (
                <li key={item.id} className={styles.line}>
                  <div>
                    <strong>{item.title}</strong>
                    {item.category === "Approval" && (
                      <> · {item.id.slice(6, 14)}</>
                    )}
                    <p>
                      {item.status} · {item.priority} priority
                    </p>
                    <p>
                      Owner · {item.owner} ·{" "}
                      {item.due === null
                        ? "Unscheduled"
                        : (overdue(item) ? "Overdue · " : "Due · ") +
                          displayDateTime(item.due)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={checking}
                    onClick={() => void open(item)}
                  >
                    {item.action}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
