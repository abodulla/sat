"use client";
import { useCallback } from "react";
import { RefreshCcw } from "lucide-react";
import { displayDateTime } from "@/lib/client/format";
import type { ServiceStatus } from "@/lib/domain/service-operations";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";
import styles from "./DecisionDesk.module.css";

// Read the same audience-filtered projection a Help client can request.
// Private previews, assignments and evidence stay on the operations screen.
export function ServiceBulletin({ accountId }: { accountId: string }) {
  const load = useCallback(
    (signal: AbortSignal) =>
      dashboardJson<ServiceStatus>("/api/service-status", signal, accountId),
    [accountId],
  );
  const { data, loading, error, refresh } = useDashboardResource(load);
  return (
    <section
      className={`card ${styles.panel}`}
      aria-labelledby="admin-service-status"
    >
      <div className={styles.heading}>
        <h2 id="admin-service-status">Service status</h2>
        <button
          type="button"
          className="btn secondary small"
          onClick={refresh}
          disabled={loading}
        >
          <RefreshCcw size={16} aria-hidden />
          {error ? "Retry service status" : "Refresh status"}
        </button>
      </div>
      {loading ? (
        <p role="status">Checking for approved updates…</p>
      ) : error ? (
        <p role="alert">{error}</p>
      ) : (
        data && (
          <>
            {data.updates.length === 0 && data.notices.length === 0 ? (
              <p className="muted">No approved updates for your account.</p>
            ) : (
              <ul className={styles.list}>
                {[...data.updates, ...data.notices].map((item, i) => (
                  <li key={item.at + "-" + i} className={styles.line}>
                    <div>
                      <strong>
                        {"service" in item && typeof item.service === "string"
                          ? item.service
                          : "Announcement"}
                      </strong>
                      <p>{item.message}</p>
                    </div>
                    <small>
                      <time dateTime={item.at}>{displayDateTime(item.at)}</time>
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </section>
  );
}
