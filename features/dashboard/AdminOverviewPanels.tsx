"use client";
import { useState } from "react";
import {
  ArrowRight,
  Activity,
  Archive,
  Database,
  Gauge,
  Mail,
  Sparkles,
} from "lucide-react";
import { StudioError } from "@/components/atoms/StudioStatus";
import { displayDateTime } from "@/lib/client/format";
import type { Report } from "@/lib/domain/service-operations";
import type { reviewQueues } from "@/lib/domain/admin-overview";
import type { Page } from "@/features/studio/model";
import styles from "./AdminOverview.module.css";

export type Health = {
  accountsConfigured: boolean;
  storageConnected: boolean;
  storageProvider: string;
  aiAgentConfigured: boolean;
  checkedAt: string;
  storageLatencyMs: number | null;
  localProcessSeconds?: number;
};
export type SignIns = {
  generatedAt: string;
  activity: { daily: { date: string; events: { "sign-in": number } }[] };
};
type Action = { navigate: (page: Page) => void; refresh: () => void };
type Queues = ReturnType<typeof reviewQueues>;

export function QueueCards({
  primary,
  queues,
  pending,
  navigate,
  refresh,
}: Action & {
  primary: boolean;
  queues: Queues;
  pending?: number;
}) {
  const cards = [
    {
      title: "Approvals",
      count: queues?.approvals,
      scene: "approvals",
      detail: "Staff applications",
      reviewer: primary ? "Primary admin" : "Instructors only",
      action: "Review approvals",
      page: "admin-approvals",
    },
    {
      title: "Content",
      count: pending,
      scene: "content",
      detail: "Catalog items to review",
      reviewer: "Catalog reviewer",
      action: "Open catalog",
      page: "admin-content",
    },
    {
      title: "Moderation",
      count: queues?.incidents,
      scene: "moderation",
      detail: "Incidents and relationships",
      reviewer: queues?.reviewer
        ? "First case · " + queues.reviewer
        : "Case reviewers",
      action: "Open security center",
      page: "admin-security",
    },
  ] as const;
  return (
    <section
      className={`dash-stats ${styles.cards}`}
      aria-label="Review queues"
    >
      {cards.map((card) => (
        <article className={`ov-card ${styles.card}`} key={card.page}>
          <div
            aria-hidden="true"
            className={styles.art}
            data-scene={card.scene}
          />
          {card.count === undefined && (
            <button className="btn ghost" type="button" onClick={refresh}>
              Retry {card.title.toLowerCase()}
            </button>
          )}
          <button
            type="button"
            className={styles.queue}
            onClick={() => navigate(card.page)}
          >
            <strong>
              {card.title}
              <ArrowRight size={19} />
            </strong>
            <span className={styles.ownership}>
              <b>
                {card.count === undefined
                  ? "Unavailable"
                  : card.count.toLocaleString("en-US") + " open"}
              </b>
              <span>{card.reviewer}</span>
            </span>
            <span className="studio-sr">
              {card.detail} · {card.action}
            </span>
          </button>
        </article>
      ))}
    </section>
  );
}

export function SignInTrend({
  analytics,
  navigate,
  refresh,
}: Action & { analytics: SignIns | null }) {
  const [period, choose] = useState(7);
  const days = analytics?.activity.daily.slice(-period) ?? [];
  const counts = days.map((day) => day.events["sign-in"]);
  const max = Math.max(1, ...counts);
  const points = counts.map((n, i) => [
    counts.length === 1 ? 200 : 4 + (392 * i) / (counts.length - 1),
    109 - (n / max) * 101,
  ]);
  // Horizontal tangents keep each segment between its two observed values.
  const line = points
    .map(([x, y], i) => {
      if (!i) return `M${x} ${y}`;
      const [px, py] = points[i - 1];
      const mid = (px + x) / 2;
      return `C${mid} ${py} ${mid} ${y} ${x} ${y}`;
    })
    .join(" ");
  const total = counts.reduce((a, b) => a + b, 0);
  const date = (day: string) =>
    new Date(day + "T00:00:00Z").toLocaleDateString("en-US", {
      timeZone: "UTC",
      month: "short",
      day: "numeric",
    });
  return (
    <section className={`ov-card ${styles.panel}`}>
      <div className={styles.heading}>
        <h3>Sign-in activity</h3>
        <select
          value={period}
          aria-label="Sign-in period"
          onChange={(e) => choose(Number(e.target.value))}
        >
          <option value="7">7 days</option>
          <option value="30">30 days</option>
        </select>
      </div>
      {!analytics || !days.length ? (
        <StudioError
          title="Sign-ins unavailable"
          message="Retry the activity report."
          onRetry={refresh}
        />
      ) : (
        <>
          <p className={styles.activity}>
            <strong className={styles.total}>
              {total.toLocaleString("en-US")}
            </strong>{" "}
            sign-ins · Unique users unavailable
          </p>
          <figure
            aria-label={`${total} successful sign-ins across ${days.length} days. Daily counts follow.`}
          >
            <svg
              className={styles.trend}
              viewBox="0 0 400 116"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="admin-signin-fill"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop stopColor="currentColor" stopOpacity=".24" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".03" />
                </linearGradient>
              </defs>
              {[8, 42, 76, 109].map((y) => (
                <path key={y} d={`M4 ${y}H396`} stroke="var(--ov-line)" />
              ))}
              {points.length > 1 && (
                <g key={period}>
                  <path
                    d={line + " L396 109 H4 Z"}
                    fill="url(#admin-signin-fill)"
                  />
                  <path
                    className={styles.line}
                    d={line}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.75"
                    pathLength={1}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )}
              {points.map(([x, y], i) => (
                <circle
                  key={days[i].date}
                  cx={x}
                  cy={y}
                  r={period === 7 ? 3.6 : 2}
                  fill="var(--ov-paper)"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <title>
                    {date(days[i].date)} · {counts[i]} sign-ins
                  </title>
                </circle>
              ))}
            </svg>
            <figcaption>
              <span>{date(days[0].date)}</span> UTC{" "}
              <span>{date(days[days.length - 1].date)}</span>
            </figcaption>
          </figure>
          <details className={styles.counts}>
            <summary>Daily counts</summary>
            <small>
              UTC · Checked {displayDateTime(analytics.generatedAt)}
            </small>
            <dl>
              {days.map((day) => (
                <div key={day.date}>
                  <dt>{date(day.date)}</dt>
                  <dd>{day.events["sign-in"]}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      )}
      <button
        className={styles.link}
        type="button"
        onClick={() => navigate("admin-analytics")}
      >
        Platform analytics <ArrowRight size={16} />
      </button>
    </section>
  );
}

export function ServiceHealth({
  services,
  operations,
  navigate,
  refresh,
}: Action & { services: Health; operations: Report | null }) {
  const age = services.storageProvider === "local-file-dev" ? services.localProcessSeconds : undefined;
  return (
    <section className={`ov-card ${styles.panel}`}>
      <h3>Service health</h3>
      <p
        className={styles.connection}
        data-connected={services.storageConnected}
      >
        <Database size={17} />
        {services.storageConnected
          ? "Account storage connected"
          : "Account storage unavailable"}
      </p>
      <dl>
        <div>
          <dt>
            <Activity size={17} />
            {age == null ? "Uptime" : "Local process uptime"}
          </dt>
          <dd>{age == null ? "Unavailable" : `${Math.floor(age / 60)} min ${age % 60} s`}</dd>
        </div>
        <div>
          <dt>
            <Archive size={17} />
            Last backup
          </dt>
          <dd>Unavailable</dd>
        </div>
        <div>
          <dt>
            <Gauge size={17} />
            Storage latency
          </dt>
          <dd>
            {services.storageLatencyMs == null
              ? "Unavailable"
              : services.storageLatencyMs + " ms"}
          </dd>
        </div>
      </dl>
      <details>
        <summary>Service observations and tools</summary>
        <small>
          Storage checked {displayDateTime(services.checkedAt)} ·{" "}
          {services.storageProvider === "local-file-dev"
            ? "Local development"
            : services.storageProvider}
        </small>

        <dl>
          {operations &&
            (["email", "ai"] as const).map((id) => {
              const check = operations.observed[id];
              return (
                <div key={id}>
                  <dt>
                    {id === "email" ? (
                      <Mail size={17} />
                    ) : (
                      <Sparkles size={17} />
                    )}
                    {id === "email" ? "Email" : "AI"} · Last observation
                  </dt>
                  <dd>
                    {check ? (
                      <>
                        {check.passed ? "Passed" : "Failed"}
                        <small>{displayDateTime(check.at)}</small>
                      </>
                    ) : (
                      "No data"
                    )}
                  </dd>
                </div>
              );
            })}
        </dl>
        {!operations && (
          <StudioError
            title="Service observations unavailable"
            message="Retry the monitoring report."
            onRetry={refresh}
          />
        )}
        <div className="ov-actions">
          <button
            className={styles.link}
            type="button"
            onClick={() => navigate("admin-integrations")}
          >
            Integrations <ArrowRight size={16} />
          </button>
          <button
            className={styles.link}
            type="button"
            onClick={() => navigate("admin-backups")}
          >
            Backup &amp; recovery <ArrowRight size={16} />
          </button>
        </div>
      </details>
    </section>
  );
}
