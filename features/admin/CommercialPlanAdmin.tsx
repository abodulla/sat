"use client";

import { useLanguage as useInterfaceLanguage } from "@/features/studio/Language";
import { useCallback, useState, type FormEvent } from "react";
import {
  FEATURES,
  FEATURE_IDS,
  FEATURE_ROLES,
  PLAN_ROLES,
  type FeatureBenefit,
  type FeatureId,
  type PlanBenefits,
  type PlanDefinition,
  type PlanRole,
} from "@/lib/domain/entitlements";
import { request } from "@/lib/client/api";
import {
  dashboardJson,
  useDashboardResource,
} from "@/features/dashboard/hooks/useDashboardResource";
import {
  CommercialAccountAdmin,
  type CommercialAudit,
  CommercialAuditList,
} from "./CommercialAccountAdmin";

type Catalog = {
  revision: number;
  plans: Record<string, PlanDefinition>;
  baseline: Partial<Record<PlanRole, PlanBenefits>>;
  availability?: Partial<Record<FeatureId, boolean>>;
  audit: CommercialAudit[];
  meteredFeatures: FeatureId[];
  standardFeatures: FeatureId[];
};
type Draft = {
  planId: string;
  name: string;
  description: string;
  durationDays: number;
  active: boolean;
  roles: PlanRole[];
  benefits: PlanBenefits;
};

const endpoint = "/api/admin/commercial";
const emptyPlan = (): Draft => ({
  planId: "",
  name: "",
  description: "",
  durationDays: 0,
  active: false,
  roles: ["student"],
  benefits: {},
});

export function CommercialPlanAdmin({ accountId }: { accountId: string }) {
  const { t: ui } = useInterfaceLanguage();
  const load = useCallback(
    (signal: AbortSignal) =>
      dashboardJson<Catalog>(endpoint, signal, accountId),
    [accountId],
  );
  const { data, error, loading, refresh } = useDashboardResource(load);
  const [draft, setDraft] = useState<Draft>(emptyPlan);
  const [editing, setEditing] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [baseline, setBaseline] = useState<PlanRole | "">("");
  const [revision, setRevision] = useState(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const [platformFeature, setPlatformFeature] = useState<FeatureId | "">("");
  const [platformReason, setPlatformReason] = useState("");
  const plans = Object.entries(data?.plans ?? {});
  function begin(id: string, role: PlanRole | "" = "") {
    const plan = data?.plans[id];
    const version = plan?.versions.at(-1);
    setRevision(data?.revision ?? 0);
    setBaseline(role);
    setEditingId(version ? id : "");
    setDraft(
      role
        ? {
            ...emptyPlan(),
            roles: [role],
            benefits: data?.baseline[role] ?? {},
          }
        : version && plan
          ? { ...version, active: plan.active }
          : emptyPlan(),
    );
    setReason("");
    setFailure("");
    setMessage("");
    setEditing(true);
  }
  function setBenefit(feature: FeatureId, benefit?: FeatureBenefit) {
    setDraft((current) => {
      const benefits = { ...current.benefits };
      if (benefit) benefits[feature] = benefit;
      else delete benefits[feature];
      return { ...current, benefits };
    });
  }
  async function save(event: FormEvent, availabilityOnly = false) {
    event.preventDefault();
    if (!data || busy) return;
    if (!baseline && !editingId && Object.hasOwn(data.plans, draft.planId)) {
      setFailure(
        "Choose a different plan ID or open the existing plan from the matrix.",
      );
      return;
    }
    setBusy(true);
    setFailure("");
    setMessage("");
    const benefits = Object.fromEntries(
      Object.entries(draft.benefits).filter(([feature]) =>
        draft.roles.some((role) =>
          FEATURE_ROLES[feature as FeatureId].includes(role),
        ),
      ),
    );
    try {
      await request(
        endpoint,
        "PUT",
        {
          expectedRevision: revision,
          reason,
          ...(baseline
            ? { action: "set-baseline", role: baseline, benefits }
            : availabilityOnly
              ? {
                  action: "set-availability",
                  planId: draft.planId,
                  active: draft.active,
                }
              : { ...draft, action: "publish-plan", benefits }),
        },
        { accountId },
      );
      setEditing(false);
      setMessage(
        baseline
          ? "Standard access updated."
          : availabilityOnly
            ? "Plan availability updated."
            : "Plan version published.",
      );
      refresh();
    } catch (error) {
      setFailure(
        error instanceof Error
          ? error.message
          : "Plan changes could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function savePlatformAvailability(event: FormEvent) {
    event.preventDefault();
    if (!data || busy || !platformFeature) return;
    setBusy(true);
    setFailure("");
    setMessage("");
    try {
      await request(
        endpoint,
        "PUT",
        {
          action: "set-feature-availability",
          expectedRevision: data.revision,
          feature: platformFeature,
          enabled: data.availability?.[platformFeature] === false,
          reason: platformReason,
        },
        { accountId },
      );
      setPlatformReason("");
      setMessage("Platform feature availability updated.");
      refresh();
    } catch (error) {
      setFailure(
        error instanceof Error
          ? error.message
          : "Feature availability could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card cards-spaced" aria-label={ui("Feature entitlements")}>
      <div className="section-head">
        <h3>{ui("Feature entitlements")}</h3>
        <button
          type="button"
          className="btn ghost small"
          disabled={loading || busy}
          onClick={refresh}
        >
          {ui("Refresh plan catalog")}
        </button>
      </div>
      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}
      {loading && <p role="status">{ui("Loading the feature catalog…")}</p>}
      {message && <p role="status">{message}</p>}
      {failure && (
        <p className="notice" role="alert">
          {failure}
        </p>
      )}
      {data && (
        <>
          <div className="academy-row" style={{ flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="btn primary small"
              onClick={() => begin("")}
            >
              {ui("Create a plan")}
            </button>
            {PLAN_ROLES.map((role) => (
              <button
                type="button"
                key={role}
                className="btn ghost small"
                onClick={() => begin("", role)}
              >
                {role} {ui("standard access")}
              </button>
            ))}
          </div>
          <details>
            <summary>{ui("Platform feature availability")}</summary>
            <form onSubmit={(event) => void savePlatformAvailability(event)}>
              <p>
                {ui("Disabling a feature suspends access across plans and manual grants.")}
              </p>
              <label className="field">
                <span>{ui("Platform feature")}</span>
                <select
                  value={platformFeature}
                  onChange={(event) =>
                    setPlatformFeature(event.target.value as FeatureId | "")
                  }
                  disabled={busy || loading}
                >
                  <option value="">{ui("Choose a feature")}</option>
                  {FEATURE_IDS.map((id) => (
                    <option key={id} value={id}>
                      {FEATURES[id]} ·{" "}
                      {data.availability?.[id] === false
                        ? ui("Suspended")
                        : ui("Available")}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{ui("Reason for platform availability change")}</span>
                <input
                  required
                  maxLength={300}
                  value={platformReason}
                  onChange={(event) => setPlatformReason(event.target.value)}
                  disabled={busy || loading}
                />
              </label>
              <button
                type="submit"
                className="btn secondary small"
                disabled={!platformFeature || busy || loading}
              >
                {platformFeature &&
                data.availability?.[platformFeature] === false
                  ? ui("Restore feature availability")
                  : ui("Suspend feature availability")}
              </button>
            </form>
          </details>
          {plans.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table>
                <caption>{ui("Features by plan")}</caption>
                <thead>
                  <tr>
                    <th scope="col">{ui("Feature")}</th>
                    {plans.map(([id, plan]) => (
                      <th key={id} scope="col">
                        <button
                          type="button"
                          className="btn ghost small"
                          onClick={() => begin(id)}
                        >
                          {plan.versions.at(-1)?.name} ·{" "}
                          {plan.active ? ui("Active") : ui("Inactive")}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {FEATURE_IDS.map((feature) => (
                    <tr key={feature}>
                      <th scope="row">{FEATURES[feature]}</th>
                      {plans.map(([id, plan]) => {
                        const benefit = plan.versions.at(-1)?.benefits[feature];
                        return (
                          <td key={id}>
                            {!benefit
                              ? ui("Standard")
                              : !benefit.enabled
                                ? ui("Disabled")
                                : benefit.limit
                                  ? `${benefit.limit.count} / ${benefit.limit.window}`
                                  : ui("Enabled")}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {editing && (
            <form
              className="cards-spaced"
              onSubmit={(event) => void save(event)}
            >
              <h4>
                {baseline
                  ? `Standard access for ${baseline}`
                  : draft.name
                    ? `Configure ${draft.name}`
                    : ui("Create feature plan")}
              </h4>
              <fieldset disabled={busy} style={{ minWidth: 0 }}>
                {!baseline && (
                  <>
                    <label className="field">
                      <span>{ui("Plan ID")}</span>
                      <input
                        required
                        value={draft.planId}
                        readOnly={Boolean(editingId)}
                        pattern="[a-z0-9][a-z0-9-]{2,63}"
                        onChange={(event) =>
                          setDraft({ ...draft, planId: event.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>{ui("Plan name")}</span>
                      <input
                        required
                        maxLength={80}
                        value={draft.name}
                        onChange={(event) =>
                          setDraft({ ...draft, name: event.target.value })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>{ui("Description")}</span>
                      <textarea
                        required
                        maxLength={500}
                        value={draft.description}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            description: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="field">
                      <span>{ui("Duration in days")}</span>
                      <input
                        required
                        type="number"
                        min={1}
                        max={3650}
                        value={draft.durationDays || ""}
                        onChange={(event) =>
                          setDraft({
                            ...draft,
                            durationDays: Number(event.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft.active}
                        onChange={(event) =>
                          setDraft({ ...draft, active: event.target.checked })
                        }
                      />{" "}
                      {ui("Available for new assignments")}
                    </label>
                    <fieldset style={{ minWidth: 0 }}>
                      <legend>{ui("Eligible roles")}</legend>
                      {PLAN_ROLES.map((role) => (
                        <label key={role} style={{ marginInlineEnd: 12 }}>
                          <input
                            type="checkbox"
                            checked={draft.roles.includes(role)}
                            onChange={(event) =>
                              setDraft({
                                ...draft,
                                roles: event.target.checked
                                  ? [...draft.roles, role]
                                  : draft.roles.filter((item) => item !== role),
                              })
                            }
                          />{" "}
                          {role}
                        </label>
                      ))}
                    </fieldset>
                  </>
                )}
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{ui("Feature")}</th>
                        <th scope="col">{ui("Access")}</th>
                        <th scope="col">{ui("Limit")}</th>
                        <th scope="col">{ui("Window")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {FEATURE_IDS.filter((feature) =>
                        draft.roles.some((role) =>
                          FEATURE_ROLES[feature].includes(role),
                        ),
                      ).map((feature) => {
                        const benefit = draft.benefits[feature];
                        const canLimit =
                          benefit?.enabled &&
                          data.meteredFeatures.includes(feature);
                        const inherited =
                          baseline && data.standardFeatures.includes(feature)
                            ? "Default enabled"
                            : baseline
                              ? "Default disabled"
                              : "Standard";
                        return (
                          <tr key={feature}>
                            <th scope="row">{FEATURES[feature]}</th>
                            <td>
                              <select
                                aria-label={FEATURES[feature] + " access"}
                                value={benefit ? String(benefit.enabled) : ""}
                                onChange={(event) =>
                                  setBenefit(
                                    feature,
                                    event.target.value
                                      ? {
                                          enabled:
                                            event.target.value === "true",
                                        }
                                      : undefined,
                                  )
                                }
                              >
                                <option value="">{inherited}</option>
                                <option value="true">{ui("Enabled")}</option>
                                <option value="false">{ui("Disabled")}</option>
                              </select>
                            </td>
                            <td>
                              {canLimit && (
                                <input
                                  aria-label={FEATURES[feature] + " limit"}
                                  type="number"
                                  min={1}
                                  max={100000}
                                  placeholder={ui("Unlimited")}
                                  value={benefit.limit?.count ?? ""}
                                  onChange={(event) =>
                                    setBenefit(feature, {
                                      enabled: true,
                                      ...(event.target.value
                                        ? {
                                            limit: {
                                              count: Number(event.target.value),
                                              window:
                                                benefit.limit?.window ?? "day",
                                            },
                                          }
                                        : {}),
                                    })
                                  }
                                />
                              )}
                            </td>
                            <td>
                              {canLimit && benefit.limit && (
                                <select
                                  aria-label={
                                    FEATURES[feature] + " usage window"
                                  }
                                  value={benefit.limit.window}
                                  onChange={(event) =>
                                    setBenefit(feature, {
                                      enabled: true,
                                      limit: {
                                        count: benefit.limit!.count,
                                        window: event.target
                                          .value as NonNullable<
                                          FeatureBenefit["limit"]
                                        >["window"],
                                      },
                                    })
                                  }
                                >
                                  <option value="day">{ui("UTC day")}</option>
                                  <option value="month">{ui("UTC month")}</option>
                                  {!baseline && (
                                    <option value="assignment">
                                      {ui("Pass duration")}
                                    </option>
                                  )}
                                </select>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <label className="field">
                  <span>{ui("Reason for this change")}</span>
                  <input
                    required
                    maxLength={300}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
                <div
                  className="academy-row"
                  style={{ flexWrap: "wrap", gap: 8 }}
                >
                  <button
                    type="submit"
                    className="btn primary small"
                    disabled={busy || !draft.roles.length}
                  >
                    {baseline ? ui("Save standard access") : ui("Publish plan version")}
                  </button>
                  {!baseline && editingId && (
                    <button
                      type="button"
                      className="btn secondary small"
                      disabled={busy || !reason.trim()}
                      onClick={(event) => void save(event, true)}
                    >
                      {ui("Save availability only")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn ghost small"
                    onClick={() => setEditing(false)}
                  >
                    {ui("Cancel editing")}
                  </button>
                </div>
              </fieldset>
            </form>
          )}
          <CommercialAccountAdmin
            accountId={accountId}
            catalogRevision={data.revision}
          />
          <CommercialAuditList title={ui("Catalog audit log")} audit={data.audit} />
        </>
      )}
    </section>
  );
}
