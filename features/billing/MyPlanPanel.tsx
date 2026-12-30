"use client";
import { dynamicWorkspaceEnabled } from "@/lib/domain/workspace-experience";

import { useEffect, useCallback, useId, useState } from "react";
import {
  BadgeCheck,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  Clock3,
  Columns2,
  History,
  Layers3,
  ListChecks,
  LockKeyhole,
  Palette,
  RefreshCw,
  Sparkles,
  Ticket,
} from "lucide-react";
import {
  FEATURES,
  FEATURE_IDS,
  FEATURE_ROLES,
  type EntitlementSnapshot,
  type FeatureId,
  type PlanAssignment,
  type PlanVersion,
} from "@/lib/domain/entitlements";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";
import { useStudyPlanAccess } from "@/features/academy/StudyFeatureAccess";
import {
  studentFeatureNames,
  studentFeatures,
} from "@/lib/domain/student-entitlements";
import styles from "./MyPlanPanel.module.css";

type PlanView = {
  access: EntitlementSnapshot;
  history: {
    assignment: PlanAssignment;
    version?: PlanVersion;
    status: string;
  }[];
  plans: PlanVersion[];
  checkoutAvailable: boolean;
};

const date = (value: string) =>
  new Date(value).toLocaleString("en-US", { dateStyle: "medium", timeStyle:"long", calendar:"gregory" });

const groups = [
  { title: "Workspaces & AI", icon: Sparkles },
  { title: "SAT practice", icon: BookOpen },
  { title: "Progress & insights", icon: ChartNoAxesCombined },
  { title: "Personalization", icon: Palette },
] as const;

const category: Record<FeatureId, (typeof groups)[number]["title"]> = {
  "workspace.ai": "Workspaces & AI",
  "workspace.dynamic": "Workspaces & AI",
  "ai.tutoring": "Workspaces & AI",
  "ai.explanations": "Workspaces & AI",
  "exams.full": "SAT practice",
  "practice.sets": "SAT practice",
  "questions.bank": "SAT practice",
  "study.vocabulary": "SAT practice",
  "study.adaptive": "Progress & insights",
  "analytics.advanced": "Progress & insights",
  "mastery.recovery": "Progress & insights",
  "reports.detailed": "Progress & insights",
  "personalization.colors": "Personalization",
  "personalization.shapes": "Personalization",
  "personalization.animations": "Personalization",
  "personalization.dashboard": "Personalization",
};

function Benefits({
  access,
  eligible,
}: {
  access: EntitlementSnapshot;
  eligible: FeatureId[];
}) {
  const metered = eligible.filter((id) => access.features[id].usage);
  return (
    <>
      {metered.length > 0 && (
        <div className={styles.usage} role="group" aria-label="Remaining usage">
          {metered.map((id) => {
            const { usage, source } = access.features[id];
            if (!usage) return null;
            const ends =
              source === "plan" && usage.resetsAt === access.activePlan?.endsAt;
            return (
              <div key={id} className={styles.allowance}>
                <div>
                  <strong>{FEATURES[id]}</strong>
                  <span>
                    {usage.remaining} of {usage.limit} remaining
                  </span>
                </div>
                <progress
                  aria-label={FEATURES[id] + " " + "remaining"}
                  max={usage.limit}
                  value={usage.remaining}
                />
                {usage.resetsAt && (
                  <small>
                    <Clock3 size={14} aria-hidden />
                    <time dateTime={usage.resetsAt}>
                      {ends ? "Pass ends" : "Resets"}{" "}
                      {new Date(usage.resetsAt).toLocaleString("en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </time>
                  </small>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className={styles.groups}>
        {groups.map(({ title, icon: Icon }) => {
          const items = eligible.filter((id) => category[id] === title);
          if (!items.length) return null;
          return (
            <div key={title} className={styles.group}>
              <h4>
                <span>
                  <Icon size={19} aria-hidden />
                </span>
                {title}
              </h4>
              <ul>
                {items.map((id) => {
                  const { allowed, reason, source } = access.features[id];
                  const limited = reason === "usage_limit";
                  const Mark = allowed ? Check : limited ? Clock3 : LockKeyhole;
                  return (
                    <li key={id} data-available={allowed}>
                      <Mark
                        size={16}
                        strokeWidth={allowed ? 2.6 : 2}
                        aria-hidden
                      />
                      <span>
                        {FEATURES[id]}
                        {allowed ? (
                          <span className={styles.sr}> included</span>
                        ) : (
                          <small>
                            {limited ? "Limit reached" : "Unavailable"}
                          </small>
                        )}
                        {source === "grant" && <small>Access by grant</small>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}

function HourlyLimits({
  access,
  error,
  retry,
}: ReturnType<typeof useStudyPlanAccess>) {
  return (
    <section className={styles.hourly} aria-label="Hourly AI limits">
      <h4>
        <Clock3 size={16} aria-hidden />
        Hourly AI limits
      </h4>
      {access?.coverage?.map((item,i)=><div key={i}>
        <strong>{item.source==="sponsorship" ? item.name : (item.source==="personal"?"Personal":"Family gift")+" · "+item.name}</strong>
        <p>Ends <time dateTime={item.endsAt}>{date(item.endsAt)}</time></p>
        {item.allowances && <p>{studentFeatures.map(k=>studentFeatureNames[k]+" "+item.allowances![k]+"/hour").join(" · ")}</p>}
      </div>)}
      {error ? (
        <p role="alert">
          {error}{" "}
          <button type="button" className={styles.refresh} onClick={retry}>
            Retry limits
          </button>
        </p>
      ) : access ? (
        <dl>
          {studentFeatures.map((feature) => {
            const limit = access.features[feature];
            const exhausted = access.usage?.[feature]?.remaining === 0;
            return (
              <div key={feature}>
                <dt>{studentFeatureNames[feature]}</dt>
                <dd>
                  {limit > 0
                    ? limit + (limit === 1 ? " request" : " requests")
                    : exhausted
                      ? "Limit reached"
                      : "Unavailable"}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <p role="status">Checking AI limits…</p>
      )}
    </section>
  );
}

function ComparePlans({
  plans,
  eligible,
}: {
  plans: PlanVersion[];
  eligible: FeatureId[];
}) {
  const [selected, select] = useState("");
  const alternative = plans.find((plan) => plan.planId === selected);
  const columns = alternative ? [alternative] : plans;
  if (!plans.length)
    return (
      <div className={styles.empty}>
        <Layers3 size={26} aria-hidden />
        <strong>No plans to compare yet</strong>
        <span>New plans for your account will appear here.</span>
      </div>
    );
  return (
    <div className={styles.compare}>
      <label>
        Plan to review
        <select
          value={alternative?.planId ?? ""}
          onChange={(event) => select(event.target.value)}
        >
          <option value="">All plans</option>
          {plans.map((plan) => (
            <option key={plan.planId} value={plan.planId}>
              {plan.name}
            </option>
          ))}
        </select>
      </label>
      {alternative && (
        <div className={styles.review} role="status">
          <strong>
            {alternative.name} · {alternative.durationDays} days
          </strong>
          <p>{alternative.description}</p>
          <p>Plan changes will be available when checkout opens.</p>
        </div>
      )}
      <div
        className={styles.matrix}
        tabIndex={0}
        role="region"
        aria-label="Plan comparison"
      >
        <table aria-label="Benefits by plan">
          <thead>
            <tr>
              <th scope="col">Benefit</th>
              {columns.map((plan) => (
                <th
                  key={plan.planId}
                  scope="col"
                  data-selected={alternative === plan}
                >
                  {plan.name}
                  <small>{plan.durationDays} days</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {eligible.map((feature) => (
              <tr key={feature}>
                <th scope="row">{FEATURES[feature]}</th>
                {columns.map((plan) => {
                  const benefit = plan.benefits[feature];
                  return (
                    <td key={plan.planId} data-selected={alternative === plan}>
                      {!benefit
                        ? "Standard access"
                        : !benefit.enabled
                          ? "Unavailable"
                          : benefit.limit
                            ? `${benefit.limit.count} / ${benefit.limit.window === "assignment" ? "pass" : benefit.limit.window}`
                            : "Included"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlanHistory({ history }: Pick<PlanView, "history">) {
  if (!history.length)
    return (
      <div className={styles.empty}>
        <History size={26} aria-hidden />
        <strong>No plan history yet</strong>
        <span>
          When you activate a pass, its dates and status will appear here.
        </span>
      </div>
    );
  return (
    <ul className={styles.history}>
      {history.map(({ assignment, version, status }) => (
        <li key={assignment.id}>
          <div>
            <strong>{version?.name ?? assignment.planId}</strong>
            <small>
              {date(assignment.startsAt)} –{" "}
              {date(assignment.endedAt ?? assignment.endsAt)}
            </small>
          </div>
          <span data-active={status === "active"}>{status}</span>
        </li>
      ))}
    </ul>
  );
}

const tabs = [
  { label: "Benefits & usage", compact: "Benefits", icon: ListChecks },
  { label: "Compare plans", compact: "Compare", icon: Columns2 },
  { label: "Plan history", compact: "History", icon: History },
];

export function MyPlanPanel({ accountId }: { accountId: string }) {
  const load = useCallback(
    (signal: AbortSignal) =>
      dashboardJson<PlanView>("/api/account/plan", signal, accountId),
    [accountId],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  const student = data?.access.role === "student" || data?.access.role === "instructor";
  const hourly = useStudyPlanAccess(student ? accountId : null);
  const [tab, setTab] = useState(0);
  const id = useId();
  const active = data?.history.find((item) => item.status === "active");
  const endsAt = active?.assignment.endsAt;
  useEffect(()=>{
    if (!endsAt) return;
    const timer = window.setTimeout(refresh, Math.min(2147483647,Math.max(500,Date.parse(endsAt)-Date.now()+100)));
    return ()=>clearTimeout(timer);
  },[endsAt,refresh,data]);
  const latest = data?.history[0];
  const eligible = data
    ? FEATURE_IDS.filter((feature) =>
        (dynamicWorkspaceEnabled || feature !== "workspace.dynamic") && FEATURE_ROLES[feature].includes(data.access.role),
      )
    : [];
  const included = eligible.filter((feature) => {
    const decision = data?.access.features[feature];
    return decision?.allowed || decision?.reason === "usage_limit";
  }).length;

  return (
    <section className={styles.panel} aria-label="My Plan">
      <header className={styles.banner}>
        <div>
          <h3>
            <Ticket size={17} aria-hidden />
            My Plan
          </h3>
          {data && (
            <>
              <strong>
                {active
                  ? (active.version?.name ?? active.assignment.planId)
                  : "Standard access"}
              </strong>
              <div className={styles.summary}>
                <span>
                  <BadgeCheck size={17} aria-hidden />
                  {included} {included === 1 ? "feature" : "features"} included
                </span>
                {active ? (
                  <span>
                    <CalendarDays size={16} aria-hidden />
                    Access ends {date(active.assignment.endsAt)}
                  </span>
                ) : (
                  latest?.status === "expired" && (
                    <span>
                      Last pass expired {date(latest.assignment.endsAt)}
                    </span>
                  )
                )}
              </div>
            </>
          )}
        </div>
      </header>
      <div className={styles.toolbar}>
        {data && (
          <div role="tablist" aria-label="Plan details" className={styles.tabs}>
            {tabs.map(({ label, compact, icon: Icon }, index) => (
              <button
                key={label}
                type="button"
                role="tab"
                id={id + "-tab-" + index}
                aria-controls={id + "-panel-" + index}
                aria-selected={index === tab}
                aria-label={label}
                tabIndex={tab === index ? 0 : -1}
                onClick={() => setTab(index)}
                onKeyDown={(event) => {
                  const next = {
                    ArrowLeft: (index + tabs.length - 1) % tabs.length,
                    ArrowRight: (index + 1) % tabs.length,
                    Home: 0,
                    End: tabs.length - 1,
                  }[event.key];
                  if (next === undefined) return;
                  event.preventDefault();
                  setTab(next);
                  document.getElementById(id + "-tab-" + next)?.focus();
                }}
              >
                <Icon size={17} aria-hidden />
                <span>{label}</span>
                <span>{compact}</span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={styles.refresh}
          disabled={loading}
          onClick={() => {
            refresh();
            if (student) hourly.retry();
          }}
          aria-label="Refresh plan"
          title="Refresh plan"
        >
          <RefreshCw size={16} aria-hidden />
          <span>Refresh plan</span>
        </button>
      </div>
      {loading && (
        <p className={data ? styles.sr : styles.message} role="status">
          Loading plan access…
        </p>
      )}
      {error && (
        <p className={styles.message} role="alert">
          {error}
        </p>
      )}
      {data &&
        tabs.map(({ label }, index) => (
          <div
            key={label}
            role="tabpanel"
            id={id + "-panel-" + index}
            aria-labelledby={id + "-tab-" + index}
            tabIndex={0}
            hidden={index !== tab}
          >
            {index === 0 ? (
              <>
                <Benefits access={data.access} eligible={eligible} />
                {student && <HourlyLimits {...hourly} />}
              </>
            ) : index === 1 ? (
              <ComparePlans plans={data.plans} eligible={eligible} />
            ) : (
              <PlanHistory history={data.history} />
            )}
          </div>
        ))}
    </section>
  );
}
