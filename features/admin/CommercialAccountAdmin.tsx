"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  FEATURES,
  FEATURE_IDS,
  FEATURE_ROLES,
  type EntitlementSnapshot,
  type FeatureGrant,
  type PlanAssignment,
  type PlanVersion,
} from "@/lib/domain/entitlements";
import {
  studentFeatureNames,
  studentFeatures,
  type StudentPlanAccess,
} from "@/lib/domain/student-entitlements";
import { ApiError, request } from "@/lib/client/api";

export type CommercialAudit = {
  id: string;
  at: string;
  actorId: string;
  action: string;
  detail: string;
  reason: string;
};
type AccountView = {
  study?: StudentPlanAccess;
  accountId: string;
  access: Omit<EntitlementSnapshot, "preferences">;
  history: {
    assignment: PlanAssignment;
    version?: PlanVersion;
    status: string;
  }[];
  plans: PlanVersion[];
  record: {
    revision: number;
    grants: FeatureGrant[];
    audit: CommercialAudit[];
    counters: Record<string, { period: string; used: number; total: number }>;
  };
};
const endpoint = "/api/admin/commercial/account";
const formatDate = (value: string) => new Date(value).toLocaleString("en-US");

export function CommercialAuditList({
  title,
  audit,
}: {
  title: string;
  audit: CommercialAudit[];
}) {
  return (
    <details>
      <summary>
        {title} ({audit.length})
      </summary>
      {audit.length ? (
        <ul>
          {[...audit].reverse().map((item) => (
            <li key={item.id}>
              <strong>{item.action}</strong> · {item.detail} ·{" "}
              {formatDate(item.at)}
              <p>
                {item.reason}{" "}
                <span className="muted">Administrator {item.actorId}</span>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p>No audit events recorded.</p>
      )}
    </details>
  );
}

export function CommercialAccountAdmin({
  accountId,
  catalogRevision,
}: {
  accountId: string;
  catalogRevision: number;
}) {
  const [target, setTarget] = useState("");
  const [account, setAccount] = useState<AccountView | null>(null);
  const [openedRevision, setOpenedRevision] = useState(catalogRevision);
  const [planId, setPlanId] = useState("");
  const [source, setSource] = useState("manual");
  const [reason, setReason] = useState("");
  const [feature, setFeature] = useState("");
  const [duration, setDuration] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const lock = useRef(false);

  async function run(action: () => Promise<AccountView>, message = "") {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setFailure("");
    setNotice("");
    try {
      setAccount(await action());
      setOpenedRevision(catalogRevision);
      setReason("");
      setNotice(message);
    } catch (error) {
      if (error instanceof ApiError && [401, 403].includes(error.status))
        setAccount(null);
      setFailure(
        error instanceof Error
          ? error.message
          : "Account access could not be loaded.",
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  function open(event: FormEvent) {
    event.preventDefault();
    setAccount(null);
    setPlanId("");
    setFeature("");
    void run(async () => {
      const reference = target.trim();
      const lookup = reference.includes("@")
        ? (
            await request<{ user: { id: string } }>(
              "/api/admin/users?email=" + encodeURIComponent(reference),
              "GET",
              undefined,
              { accountId },
            )
          ).user.id
        : reference;
      return request<AccountView>(
        endpoint + "?id=" + encodeURIComponent(lookup),
        "GET",
        undefined,
        { accountId },
      );
    });
  }
  function change(action: string, fields: Record<string, unknown>) {
    if (!account || !reason.trim() || stale) return;
    void run(
      () =>
        request<AccountView>(
          endpoint,
          "PUT",
          {
            accountId: account.accountId,
            expectedRevision: account.record.revision,
            reason,
            action,
            ...fields,
          },
          { accountId },
        ),
      "Account access updated.",
    );
  }
  const stale = openedRevision !== catalogRevision;
  const plan = account?.plans.find((item) => item.planId === planId);
  return (
    <section
      className="cards-spaced"
      aria-label="Account plan assignments"
      style={{ overflowWrap: "anywhere", minWidth: 0 }}
    >
      <h4>Account plan assignments</h4>
      <form
        onSubmit={open}
        className="academy-row"
        style={{ flexWrap: "wrap", gap: 8 }}
      >
        <label className="field">
          <span>Account email or ID</span>
          <input
            required
            maxLength={128}
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            disabled={pending}
          />
        </label>
        <button
          type="submit"
          className="btn secondary small"
          disabled={pending}
        >
          Open account
        </button>
      </form>
      {failure && (
        <p className="notice" role="alert">
          {failure}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {account && (
        <>
          <p>
            <strong>{account.accountId}</strong> · {account.access.role}
          </p>
          {account.study && (
            <section
              aria-label="Current study coverage"
              style={{ overflowWrap: "anywhere" }}
            >
              <h5>
                Current study coverage ·{" "}
                {account.access.activePlan
                  ? (account.access.activePlan.tier ?? "Custom")
                  : "Free"}
              </h5>
              <p>
                Hourly limits after plan checks ·{" "}
                {studentFeatures
                  .map(
                    (feature) =>
                      studentFeatureNames[feature] +
                      " " +
                      account.study!.features[feature],
                  )
                  .join(" · ")}
              </p>
              {account.study.coverage?.length ? (
                <>
                  <p>
                    Overlapping passes use the highest allowance per feature.
                    Commercial restrictions and usage caps still apply.
                  </p>
                  <ul>
                    {account.study.coverage.map((pass, i) => (
                      <li key={i}>
                        {pass.source} · {pass.name} · expires{" "}
                        {formatDate(pass.endsAt)}
                        {pass.allowances &&
                          " · " +
                            studentFeatures
                              .map(
                                (feature) =>
                                  feature + " " + pass.allowances![feature],
                              )
                              .join(" / ")}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>No active personal, family or sponsored passes.</p>
              )}
              <p>
                Plan changes preserve extended time, study history and
                coursework. Expired assignments revert to standard access with
                remaining eligible coverage.
              </p>
            </section>
          )}
          {stale && (
            <p className="notice" role="status">
              The catalog changed. Open the account again to refresh eligible
              plans.
            </p>
          )}
          <fieldset disabled={pending || stale} style={{ minWidth: 0 }}>
            <label className="field">
              <span>Reason for assignment or grant changes</span>
              <input
                value={reason}
                maxLength={300}
                onChange={(event) => setReason(event.target.value)}
              />
            </label>
            <div className="academy-row" style={{ flexWrap: "wrap", gap: 8 }}>
              <label className="field">
                <span>Eligible plan</span>
                <select
                  value={planId}
                  onChange={(event) => setPlanId(event.target.value)}
                >
                  <option value="">Choose a plan</option>
                  {account.plans.map((item) => (
                    <option key={item.planId} value={item.planId}>
                      {item.name} · v{item.version} · {item.durationDays} days
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Assignment source</span>
                <select
                  value={source}
                  onChange={(event) => setSource(event.target.value)}
                >
                  <option value="manual">Manual</option>
                  <option value="promotion">Promotion</option>
                </select>
              </label>
              <button
                type="button"
                className="btn primary small"
                disabled={!plan || !reason.trim()}
                onClick={() => {
                  if (plan)
                    change("assign-plan", {
                      planId: plan.planId,
                      planVersion: plan.version,
                      source,
                    });
                }}
              >
                {account.access.activePlan
                  ? "Replace current plan"
                  : "Assign plan"}
              </button>
            </div>
            <div className="academy-row" style={{ flexWrap: "wrap", gap: 8 }}>
              <label className="field">
                <span>Feature to grant</span>
                <select
                  value={feature}
                  onChange={(event) => setFeature(event.target.value)}
                >
                  <option value="">Choose a feature</option>
                  {FEATURE_IDS.filter((id) =>
                    FEATURE_ROLES[id].includes(account.access.role),
                  ).map((id) => (
                    <option key={id} value={id}>
                      {FEATURES[id]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Grant duration in days</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={duration}
                  onChange={(event) => setDuration(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn secondary small"
                disabled={!feature || !reason.trim() || Number(duration) < 1}
                onClick={() =>
                  change("grant-feature", {
                    feature,
                    durationDays: Number(duration),
                  })
                }
              >
                Grant access
              </button>
            </div>
            <h5>Assignments</h5>
            {account.history.length ? (
              <ul>
                {account.history.map(({ assignment, version, status }) => (
                  <li key={assignment.id}>
                    {assignment.tier && assignment.tier + " · "}
                    {version?.name ?? assignment.planId} · v
                    {assignment.planVersion} · {status} ·{" "}
                    {formatDate(assignment.startsAt)} to{" "}
                    {formatDate(assignment.endedAt ?? assignment.endsAt)}
                    {status === "active" && (
                      <button
                        type="button"
                        className="btn ghost small"
                        disabled={!reason.trim()}
                        onClick={() =>
                          change("end-plan", { assignmentId: assignment.id })
                        }
                      >
                        End assignment
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No plan assignments.</p>
            )}
            <h5>Manual grants</h5>
            {account.record.grants.length ? (
              <ul>
                {account.record.grants.map((grant) => {
                  const status = grant.revokedAt
                    ? "Revoked"
                    : Date.parse(grant.endsAt) <= Date.now()
                      ? "Expired"
                      : "Active";
                  return (
                    <li key={grant.id}>
                      {FEATURES[grant.feature]} · {status} ·{" "}
                      {formatDate(grant.revokedAt ?? grant.endsAt)}
                      {status === "Active" && (
                        <button
                          type="button"
                          className="btn ghost small"
                          disabled={!reason.trim()}
                          onClick={() =>
                            change("revoke-grant", { grantId: grant.id })
                          }
                        >
                          Revoke grant
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No manual feature grants.</p>
            )}
          </fieldset>
          <details>
            <summary>Entitlement usage</summary>
            {Object.keys(account.record.counters).length > 0 ? (
              <ul>
                {Object.entries(account.record.counters).map(
                  ([key, counter]) => {
                    const [reference, feature, window] = key.split(":");
                    const assignment = account.history.find(
                      (item) => item.assignment.id === reference,
                    );
                    return (
                      <li key={key}>
                        {FEATURES[feature as keyof typeof FEATURES]} ·{" "}
                        {assignment?.version?.name ?? reference} · {window} ·{" "}
                        {counter.used} in the window beginning{" "}
                        {formatDate(counter.period)} · {counter.total} total
                      </li>
                    );
                  },
                )}
              </ul>
            ) : (
              <p>No metered usage recorded.</p>
            )}
          </details>
          <CommercialAuditList
            title="Account audit log"
            audit={account.record.audit}
          />
        </>
      )}
    </section>
  );
}
