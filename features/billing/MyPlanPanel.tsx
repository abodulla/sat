"use client";

import { useCallback, useState } from "react";
import {
  FEATURES,
  FEATURE_IDS,
  FEATURE_ROLES,
  type EntitlementSnapshot,
  type PlanAssignment,
  type PlanVersion,
} from "@/lib/domain/entitlements";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";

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
const date = (value: string) => new Date(value).toLocaleDateString();

export function MyPlanPanel({ accountId }: { accountId: string }) {
  const load = useCallback(
    (signal: AbortSignal) =>
      dashboardJson<PlanView>("/api/account/plan", signal, accountId),
    [accountId],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  const [selected, select] = useState("");
  const active = data?.history.find((item) => item.status === "active");
  const latest = data?.history[0];
  const alternative = data?.plans.find((plan) => plan.planId === selected);
  const eligible = data
    ? FEATURE_IDS.filter((feature) =>
        FEATURE_ROLES[feature].includes(data.access.role),
      )
    : [];

  return (
    <section className="card cards-spaced" aria-label="My Plan">
      <div className="section-head">
        <h3>My Plan</h3>
        <button
          type="button"
          className="btn ghost small"
          disabled={loading}
          onClick={refresh}
        >
          Refresh plan
        </button>
      </div>
      {loading && <p role="status">Loading plan access…</p>}
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {data && (
        <>
          {active ? (
            <p>
              <strong>
                {active.version?.name ?? active.assignment.planId}
              </strong>{" "}
              · Access ends {date(active.assignment.endsAt)}
            </p>
          ) : (
            <p>
              {latest?.status === "expired"
                ? "Your last pass expired on " +
                  date(latest.assignment.endsAt) +
                  ". "
                : ""}
              Your account has standard access and any current grants.
            </p>
          )}
          <details>
            <summary>Current benefits and remaining usage</summary>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    <th scope="col">Access</th>
                    <th scope="col">Allowance resets</th>
                  </tr>
                </thead>
                <tbody>
                  {eligible.map((feature) => {
                    const decision = data.access.features[feature];
                    return (
                      <tr key={feature}>
                        <th scope="row">{FEATURES[feature]}</th>
                        <td>
                          {decision.usage
                            ? `${decision.usage.remaining} of ${decision.usage.limit} remaining`
                            : decision.allowed
                              ? "Included"
                              : "Unavailable"}
                        </td>
                        <td>
                          {decision.usage?.resetsAt
                            ? new Date(decision.usage.resetsAt).toLocaleString()
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
          <details>
            <summary>Compare plans or review a change</summary>
            {data.plans.length ? (
              <>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Benefit</th>
                        {data.plans.map((plan) => (
                          <th key={plan.planId} scope="col">
                            {plan.name} · {plan.durationDays} days
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {eligible.map((feature) => (
                        <tr key={feature}>
                          <th scope="row">{FEATURES[feature]}</th>
                          {data.plans.map((plan) => {
                            const benefit = plan.benefits[feature];
                            return (
                              <td key={plan.planId}>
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
                <label className="field">
                  <span>Plan to review</span>
                  <select
                    value={selected}
                    onChange={(event) => select(event.target.value)}
                  >
                    <option value="">Select a plan</option>
                    {data.plans.map((plan) => (
                      <option key={plan.planId} value={plan.planId}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                </label>
                {alternative && (
                  <div>
                    <p>
                      <strong>{alternative.name}</strong> ·{" "}
                      {alternative.durationDays} days
                    </p>
                    <p>{alternative.description}</p>
                    <p>
                      Self-service upgrades and downgrades will be available
                      when checkout opens.
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p>No plans are currently available for your account role.</p>
            )}
          </details>
          <details>
            <summary>Plan history</summary>
            {data.history.length ? (
              <ul>
                {data.history.map(({ assignment, version, status }) => (
                  <li key={assignment.id}>
                    {version?.name ?? assignment.planId} · {status} ·{" "}
                    {date(assignment.startsAt)} to{" "}
                    {date(assignment.endedAt ?? assignment.endsAt)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>Your plan history is empty.</p>
            )}
          </details>
        </>
      )}
    </section>
  );
}
