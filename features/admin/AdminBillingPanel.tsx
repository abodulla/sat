"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Plus, RefreshCw, Save } from "lucide-react";
import { LicensePlanning } from "./LicensePlanning";
import { CommercialPlanAdmin } from "./CommercialPlanAdmin";
import { SectionHeading } from "@/components/ui/StudioUI";
import {
  studentFeatureNames,
  studentFeatures,
  type StudentFeature,
} from "@/lib/domain/student-entitlements";
import { ApiError, request } from "@/lib/client/api";
import type {
  BillingMode,
  BillingPlan,
  BillingTransaction,
  PublicBillingOrder,
} from "@/lib/domain/billing";
import {
  billingStatusLabel,
  formatEgp,
  parseEgpAmount,
} from "@/features/billing/billing-view-model";

type Configuration = {
  enabled: boolean;
  checkoutAvailable: boolean;
  mode: BillingMode;
  currency: "EGP";
  missing: string[];
};
type Catalog = {
  revision: number;
  plans: BillingPlan[];
  configuration: Configuration;
};
type AdminOrder = PublicBillingOrder & {
  buyerId: string;
  providerOrderId: string | null;
  transactions: BillingTransaction[];
};
type Overview = { orders: AdminOrder[]; configuration: Configuration };
type Draft = {
  id: string;
  name: string;
  description: string;
  price: string;
  durationDays: string;
  features: string;
  limits: Record<StudentFeature, string>;
  active: boolean;
};
function planLimits(plan?: BillingPlan): Record<StudentFeature, string> {
  const values = plan?.entitlements;
  return {
    tutor: String(values?.tutor ?? 0),
    agent: String(values?.agent ?? 0),
    coach: String(values?.coach ?? 0),
  };
}
const emptyDraft = (): Draft => ({
  id: "",
  name: "",
  description: "",
  price: "",
  durationDays: "30",
  features: "",
  limits: planLimits(),
  active: false,
});

export function AdminBillingPanel({ accountId }: { accountId: string }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editing, setEditing] = useState(false);
  const [expectedRevision, setExpectedRevision] = useState<number | null>(null);
  const [conflict, setConflict] = useState(false);
  const [orderReference, setOrderReference] = useState("");
  const [reconciling, setReconciling] = useState<string | null>(null);
  const mounted = useRef(true);
  const pending = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [plans, orders] = await Promise.all([
        request<Catalog>("/api/admin/billing/plans", "GET", undefined, {
          accountId,
          timeoutMs: 20_000,
        }),
        request<Overview>("/api/admin/billing", "GET", undefined, {
          accountId,
          timeoutMs: 20_000,
        }),
      ]);
      if (mounted.current) {
        setCatalog(plans);
        setOverview(orders);
      }
    } catch (err) {
      if (mounted.current)
        setError(
          err instanceof Error
            ? err.message
            : "Billing settings could not be loaded.",
        );
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [accountId]);
  useEffect(() => {
    void load();
  }, [load]);
  function beginEdit(plan?: BillingPlan) {
    setDraft(
      plan
        ? {
            id: plan.id,
            name: plan.name,
            description: plan.description,
            price: (plan.amountCents / 100).toFixed(2),
            durationDays: String(plan.durationDays),
            features: plan.features.join("\n"),
            limits: planLimits(plan),
            active: plan.active,
          }
        : emptyDraft(),
    );
    setExpectedRevision(catalog?.revision ?? null);
    setEditing(Boolean(plan));
    setConflict(false);
    setError("");
    setNotice("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!catalog || pending.current || conflict) return;
    setError("");
    setNotice("");
    try {
      const amountCents = parseEgpAmount(draft.price);
      const durationDays = Number(draft.durationDays);
      if (
        !Number.isInteger(durationDays) ||
        durationDays < 1 ||
        durationDays > 365
      )
        throw new Error("Choose a pass duration between 1 and 365 days.");
      pending.current = true;
      setBusy(true);
      await request(
        "/api/admin/billing/plans",
        "POST",
        {
          expectedRevision: expectedRevision ?? catalog.revision,
          plan: {
            id: draft.id.trim(),
            name: draft.name.trim(),
            description: draft.description.trim(),
            amountCents,
            durationDays,
            active: draft.active,
            entitlements: Object.fromEntries(
              studentFeatures.map((key) => [key, Number(draft.limits[key])]),
            ),
            features: draft.features
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean),
          },
        },
        { accountId, timeoutMs: 20_000 },
      );
      if (!mounted.current) return;
      setDraft(emptyDraft());
      setEditing(false);
      setExpectedRevision(null);
      setNotice(
        "Plan saved. Existing orders keep the price and duration accepted at checkout.",
      );
      await load();
    } catch (err) {
      if (!mounted.current) return;
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        await load();
      }
      setError(
        err instanceof Error ? err.message : "The plan could not be saved.",
      );
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function reconcile(orderId: string, transactionId?: string) {
    if (pending.current) return;
    pending.current = true;
    setReconciling(orderId);
    setError("");
    setNotice("");
    try {
      const result = await request<{ order: AdminOrder }>(
        "/api/admin/billing/reconcile",
        "POST",
        { orderId, ...(transactionId ? { transactionId } : {}) },
        { accountId, timeoutMs: 30_000 },
      );
      if (mounted.current) {
        setOverview(
          (previous) =>
            previous && {
              ...previous,
              orders: [
                result.order,
                ...previous.orders.filter(
                  (order) => order.id !== result.order.id,
                ),
              ],
            },
        );
        setNotice(
          `${result.order.planName}: ${billingStatusLabel[result.order.status]}.`,
        );
      }
    } catch (err) {
      if (mounted.current)
        setError(
          err instanceof Error
            ? err.message
            : "The provider record could not be checked.",
        );
    } finally {
      pending.current = false;
      if (mounted.current) setReconciling(null);
    }
  }
  const configuration = catalog?.configuration ?? overview?.configuration;
  return (
    <div className="cards-spaced">
      <SectionHeading
        title="Billing & plans"
        description="Manage EGP learning passes and review payment records."
      />
      <LicensePlanning key={"planning" + accountId} accountId={accountId} />
      <CommercialPlanAdmin key={accountId} accountId={accountId} />
      <div className="section-head" style={{ marginBottom: 0 }}>
        <p className="muted">Paymob · One-time passes · No automatic renewal</p>
        <button
          type="button"
          className="btn secondary small"
          disabled={loading || busy || Boolean(reconciling)}
          onClick={() => {
            setError("");
            void load();
          }}
        >
          <RefreshCw size={15} /> Refresh billing settings
        </button>
      </div>
      {loading && <p role="status">Loading billing settings…</p>}
      {error && (
        <div className="notice" role="alert">
          <strong>Billing update needs attention</strong>
          <p>{error}</p>
        </div>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {configuration && (
        <section className="card" aria-label="Payment configuration">
          <div className="section-head" style={{ marginBottom: 12 }}>
            <h3>Payment configuration</h3>
            <span className="pill">
              {configuration.mode === "live" ? "Live mode" : "Test mode"}
            </span>
          </div>
          <p>
            {configuration.checkoutAvailable
              ? "Hosted checkout is configured."
              : "Checkout is not available to customers yet."}
          </p>
          <p className="muted" style={{ marginTop: 8 }}>
            {configuration.enabled
              ? "Payments are enabled in the server configuration."
              : "Payments are disabled in the server configuration."}{" "}
            Test transactions never activate paid access.
          </p>
          {configuration.missing.length > 0 && (
            <p
              className="tiny"
              style={{ marginTop: 12, overflowWrap: "anywhere" }}
            >
              Server setup required: {configuration.missing.join(", ")}
            </p>
          )}
        </section>
      )}
      {catalog && (
        <div
          className="grid"
          style={{
            gridTemplateColumns:
              "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
            alignItems: "start",
          }}
        >
          <section className="card">
            <div className="section-head">
              <h3>Plan catalog</h3>
              <button
                type="button"
                className="btn ghost small"
                disabled={busy}
                onClick={() => beginEdit()}
              >
                <Plus size={15} /> New plan
              </button>
            </div>
            {catalog.plans.length ? (
              catalog.plans.map((plan) => (
                <div className="settings-row" key={plan.id}>
                  <div>
                    <strong>{plan.name}</strong>
                    <p>
                      {formatEgp(plan.amountCents)} · {plan.durationDays} days ·{" "}
                      {plan.active ? "Available" : "Unavailable"}
                    </p>
                    <small className="muted">{plan.id}</small>
                  </div>
                  <button
                    type="button"
                    className="btn secondary small"
                    disabled={busy}
                    onClick={() => beginEdit(plan)}
                    aria-label={`Edit ${plan.name}`}
                  >
                    Edit
                  </button>
                </div>
              ))
            ) : (
              <p className="muted">
                No prices have been published. Create a plan using the approved
                selling price and benefits.
              </p>
            )}
          </section>
          <section className="card">
            <h3 style={{ marginBottom: 18 }}>
              {editing ? "Edit plan" : "Create a plan"}
            </h3>
            <form onSubmit={(event) => void save(event)}>
              <fieldset
                disabled={busy}
                style={{ border: 0, padding: 0, minWidth: 0 }}
              >
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="plan-id">Plan ID</label>
                    <input
                      id="plan-id"
                      value={draft.id}
                      required
                      minLength={3}
                      maxLength={64}
                      pattern="[a-z0-9][a-z0-9-]*"
                      disabled={editing}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          id: event.target.value,
                        }))
                      }
                    />
                    <p className="hint">
                      Lowercase letters, numbers and hyphens. Permanent after
                      creation.
                    </p>
                  </div>
                  <div className="field">
                    <label htmlFor="plan-name">Plan name</label>
                    <input
                      id="plan-name"
                      value={draft.name}
                      required
                      minLength={2}
                      maxLength={80}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          name: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="plan-description">Description</label>
                    <textarea
                      id="plan-description"
                      value={draft.description}
                      required
                      maxLength={500}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          description: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="plan-price">Total price in EGP</label>
                    <input
                      id="plan-price"
                      inputMode="decimal"
                      value={draft.price}
                      required
                      placeholder="0.00"
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          price: event.target.value,
                        }))
                      }
                    />
                    <p className="hint">
                      This is the total charged at checkout.
                    </p>
                  </div>
                  <div className="field">
                    <label htmlFor="plan-duration">Duration in days</label>
                    <input
                      id="plan-duration"
                      type="number"
                      min={1}
                      max={365}
                      step={1}
                      required
                      value={draft.durationDays}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          durationDays: event.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="field full">
                    <label htmlFor="plan-features">
                      Included benefits, one per line
                    </label>
                    <textarea
                      id="plan-features"
                      value={draft.features}
                      rows={4}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          features: event.target.value,
                        }))
                      }
                    />
                    <p className="hint">
                      Up to 12 benefits, each at most 120 characters. Publish
                      only benefits SAT Studio can deliver.
                    </p>
                  </div>
                  <fieldset className="field full">
                    <legend>Study feature allowances</legend>
                    <p className="hint">
                      Requests per hour across both designs. Zero adds no paid
                      allowance. Existing passes keep the limits they were
                      purchased with.
                    </p>
                    {studentFeatures.map((feature) => (
                      <label key={feature}>
                        {studentFeatureNames[feature]}
                        <input
                          type="number"
                          value={draft.limits[feature]}
                          min={0}
                          max={120}
                          step={1}
                          required
                          onChange={(event) =>
                            setDraft((previous) => ({
                              ...previous,
                              limits: {
                                ...previous.limits,
                                [feature]: event.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                    ))}
                  </fieldset>
                  <label
                    className="full"
                    style={{ display: "flex", gap: 10, alignItems: "center" }}
                  >
                    <input
                      type="checkbox"
                      checked={draft.active}
                      style={{ width: 18, height: 18 }}
                      onChange={(event) =>
                        setDraft((previous) => ({
                          ...previous,
                          active: event.target.checked,
                        }))
                      }
                    />
                    Make this plan available for purchase
                  </label>
                </div>
              </fieldset>
              {conflict && (
                <div className="notice" style={{ marginTop: 18 }}>
                  <p>
                    Another administrator changed the catalog. Your draft is
                    preserved. Compare it with the refreshed catalog before
                    saving.
                  </p>
                  <button
                    type="button"
                    className="btn secondary small"
                    style={{ marginTop: 12 }}
                    onClick={() => {
                      setExpectedRevision(catalog.revision);
                      setConflict(false);
                      setError("");
                    }}
                  >
                    I reviewed the latest catalog
                  </button>
                </div>
              )}
              <button
                type="submit"
                className="btn primary"
                disabled={busy || loading || conflict || Boolean(reconciling)}
                style={{ marginTop: 20 }}
              >
                <Save size={16} />
                {busy ? "Saving plan…" : "Save plan"}
              </button>
            </form>
          </section>
        </div>
      )}
      {overview && (
        <section
          className="card"
          aria-label="Platform payment orders"
          style={{ minWidth: 0 }}
        >
          <h3>Recent payment orders</h3>
          <p className="muted" style={{ margin: "8px 0 20px" }}>
            Payment status comes from verified provider records. Refunds are
            issued through the Paymob merchant account; incoming updates
            reconcile the pass here.
          </p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void reconcile(orderReference.trim());
            }}
            className="form-grid"
            style={{ marginBottom: 22 }}
          >
            <div className="field">
              <label htmlFor="billing-order-reference">
                Look up an order reference
              </label>
              <input
                id="billing-order-reference"
                required
                pattern="sat_[a-f0-9]{40}"
                value={orderReference}
                onChange={(event) => setOrderReference(event.target.value)}
                placeholder="sat_…"
              />
              <p className="hint">
                The recent list contains up to 200 orders. Older records remain
                available by reference.
              </p>
            </div>
            <div style={{ alignSelf: "start", paddingTop: 23 }}>
              <button
                type="submit"
                className="btn secondary"
                disabled={busy || Boolean(reconciling)}
              >
                {reconciling === orderReference
                  ? "Checking provider…"
                  : "Check order with Paymob"}
              </button>
            </div>
          </form>
          {overview.orders.length ? (
            <div
              className="cards-spaced"
              style={{ gridTemplateColumns: "minmax(0, 1fr)" }}
            >
              {overview.orders.map((order) => (
                <details
                  key={order.id}
                  style={{
                    minWidth: 0,
                    overflowWrap: "anywhere",
                    borderTop: "1px solid var(--line)",
                    paddingTop: 14,
                  }}
                >
                  <summary
                    style={{ cursor: "pointer", overflowWrap: "anywhere" }}
                  >
                    <strong>{order.planName}</strong> ·{" "}
                    {formatEgp(order.amountCents)} ·{" "}
                    {billingStatusLabel[order.status]}
                    {order.mode === "test" ? " " + "· Test" : ""}
                    {order.needsReview ? " " + "· Needs review" : ""}
                  </summary>
                  <p
                    className="tiny"
                    style={{ marginTop: 12, overflowWrap: "anywhere" }}
                  >
                    Order: {order.id}
                    <br />
                    Buyer: {order.buyerId}
                    <br />
                    Recipient: {order.beneficiaryName} ({order.beneficiaryId})
                    <br />
                    Provider order: {order.providerOrderId ?? "Not available"}
                    <br />
                    Created: {new Date(order.createdAt).toLocaleString("en-US")}
                  </p>
                  {order.receipt ? (
                    <p style={{ overflowWrap: "anywhere" }}>
                      <strong>
                        {order.mode === "test"
                          ? "Test receipt"
                          : "Verified receipt"}
                      </strong>{" "}
                      · {order.receipt.reference}
                      <br />
                      Gross {formatEgp(order.receipt.grossCents)} · Refunded{" "}
                      {formatEgp(order.receipt.refundedCents)} · Net{" "}
                      {formatEgp(order.receipt.netCents)}
                      <br />
                      Issued{" "}
                      {new Date(order.receipt.issuedAt).toLocaleString("en-US")}
                    </p>
                  ) : (
                    <p>
                      No matched receipt. Check transaction status before
                      confirming payment.
                    </p>
                  )}
                  {order.pass && (
                    <p>
                      Pass ·{" "}
                      {order.pass.active
                        ? "Active"
                        : order.mode === "test"
                          ? "Test only"
                          : order.pass.state === "active"
                            ? "Expired"
                            : order.pass.state}{" "}
                      · Ends{" "}
                      {new Date(order.pass.endsAt).toLocaleString("en-US")}
                    </p>
                  )}
                  <button
                    type="button"
                    className="btn secondary small"
                    style={{ marginTop: 12 }}
                    disabled={busy || Boolean(reconciling)}
                    onClick={() => void reconcile(order.id)}
                  >
                    {reconciling === order.id
                      ? "Checking provider…"
                      : "Refresh latest payment"}
                  </button>
                  {order.transactions.length ? (
                    <div
                      className="table-wrap"
                      role="region"
                      aria-label="Payment transaction history"
                      tabIndex={0}
                      style={{
                        marginTop: 12,
                        overflowX: "auto",
                        overflowWrap: "normal",
                      }}
                    >
                      <table className="data-table">
                        <caption className="tiny" style={{ textAlign: "left" }}>
                          Confirmed transaction observations
                        </caption>
                        <thead>
                          <tr>
                            <th>Transaction</th>
                            <th>Status</th>
                            <th>Refunded</th>
                            <th>Source</th>
                            <th>Observed</th>
                            <th>Reconcile</th>
                          </tr>
                        </thead>
                        <tbody>
                          {order.transactions.map((transaction) => (
                            <tr key={transaction.id}>
                              <td>{transaction.id}</td>
                              <td>{billingStatusLabel[transaction.status]}</td>
                              <td>
                                {transaction.refundedAmountCents === null
                                  ? "Under review"
                                  : formatEgp(transaction.refundedAmountCents)}
                              </td>
                              <td>{transaction.source}</td>
                              <td>
                                {new Date(
                                  transaction.observedAt,
                                ).toLocaleString("en-US")}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn ghost small"
                                  disabled={busy || Boolean(reconciling)}
                                  onClick={() =>
                                    void reconcile(order.id, transaction.id)
                                  }
                                  aria-label={`Recheck transaction ${transaction.id}`}
                                >
                                  Recheck
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="muted" style={{ marginTop: 12 }}>
                      No transaction has been confirmed.
                    </p>
                  )}
                </details>
              ))}
            </div>
          ) : (
            <p className="muted">No payment orders have been created.</p>
          )}
        </section>
      )}
    </div>
  );
}
