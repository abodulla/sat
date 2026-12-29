"use client";
import { useRef, useState } from "react";
import { request } from "@/lib/client/api";
import { displayDateTime } from "@/lib/client/format";
import type { Briefing, BriefingItem } from "@/lib/domain/admin-briefing";
import { unassignedCase, urgentReview } from "@/lib/domain/admin-overview";
import type { Page } from "@/features/studio/model";
import { useScopedResource } from "@/features/connections/useScopedResource";
import { setBriefingTarget } from "./briefing-target";
import styles from "./DecisionDesk.module.css";

const url = "/api/admin/briefing";
export function useBriefing(accountId: string) {
  const resource = useScopedResource<Briefing>(accountId, url);
  const [filter, select] = useState("All");
  const panel = useRef<HTMLElement>(null);
  function showQueue(filter: string) {
    select(filter);
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
    panel.current?.querySelector("ul")?.scrollTo(0, 0);
  }
  return { ...resource, filter, select, panel, showQueue };
}

export function DailyBriefing({
  accountId,
  briefing,
  navigate,
}: {
  accountId: string;
  briefing: ReturnType<typeof useBriefing>;
  navigate: (page: Page) => void;
}) {
  const { value, error, update, filter, select, panel } = briefing;
  const [checking, check] = useState(false);
  const [message, notify] = useState("");
  const items = value?.items ?? [];
  const overdue = (i: BriefingItem) =>
    i.due !== null && i.due < Date.parse(value!.generatedAt);
  const visible = items.filter(
    (i) =>
      filter === "All" ||
      i.category === filter ||
      (filter === "Unassigned" && unassignedCase(i)) ||
      (filter === "Urgent" && urgentReview(i, value!.generatedAt)) ||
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
      ref={panel} tabIndex={-1}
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
          <div className={styles.filters} aria-label="Show queue" role="group">
            {[
              "All",
              "Urgent",
              "Overdue",
              "Approval",
              "Case",
              "Unassigned",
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
