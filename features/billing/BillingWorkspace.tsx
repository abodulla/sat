"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { CircleHelp, CreditCard, Gift, ReceiptText, RefreshCw, ShieldCheck, Ticket } from "lucide-react";
import { useFamilyUpdates } from "@/features/connections/useFamilyUpdates";
import { MyPlanPanel } from "./MyPlanPanel";
import styles from "./BillingWorkspace.module.css";
import { SectionHeading } from "@/components/ui/StudioUI";
import { ApiError, request } from "@/lib/client/api";
import {
  isBillingOrderId,
  type BillingMode,
  type BillingPlan,
  type PublicBillingOrder,
  type PublicBillingPass,
} from "@/lib/domain/billing";
import {
  billingStatusLabel,
  checkedCheckoutUrl,
  formatEgp,
} from "./billing-view-model";
import {
  beginBillingCheckoutAttempt,
  clearBillingCheckoutAttempt,
  isTerminalBillingStatus,
  readBillingCheckoutAttempt,
  rejectBillingCheckoutAttempt,
  type SavedCheckoutAttempt,
} from "@/lib/domain/billing-checkout";

type Plan = Pick<
  BillingPlan,
  | "id"
  | "name"
  | "description"
  | "amountCents"
  | "currency"
  | "durationDays"
  | "features"
>;
type Catalog = {
  revision: number;
  plans: Plan[];
  checkoutAvailable: boolean;
  mode: BillingMode;
  currency: "EGP";
};
type AccountBilling = {
  orders: PublicBillingOrder[];
  passes: PublicBillingPass[];
  giftRecipients: { id: string; name: string }[];
  checkoutAvailable: boolean;
  mode: BillingMode;
  currency: "EGP";
};
const dateLabel = (value: string) =>
  new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const errorLabel = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Billing could not be loaded. Please try again.";

export function BillingWorkspace({
  role,
  accountId,
  accountName,
  onOpenConnections,
}: {
  role: "student" | "parent";
  accountId: string;
  accountName: string;
  onOpenConnections: () => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [account, setAccount] = useState<AccountBilling | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [planId, setPlanId] = useState("");
  const [beneficiaryId, setBeneficiaryId] = useState("");
  const [firstName, setFirstName] = useState(
    accountName.trim().split(/\s+/)[0] ?? "",
  );
  const [lastName, setLastName] = useState(
    accountName.trim().split(/\s+/).slice(1).join(" "),
  );
  const [phoneNumber, setPhoneNumber] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const [notice, setNotice] = useState("");
  const [savedAttempt, setSavedAttempt] = useState<SavedCheckoutAttempt | null>(
    null,
  );
  const [storageIssue, setStorageIssue] = useState("");
  const [returnIssue, setReturnIssue] = useState<"unavailable" | "retry" | null>(null);
  const [returnOrderId] = useState(() => {
    const value =
      typeof window === "undefined"
        ? null
        : new URL(window.location.href).searchParams.get("billingOrder");
    return isBillingOrderId(value) ? value : null;
  });
  const pending = useRef(false);
  const loadSequence = useRef(0);
  const clearRecipients = useCallback(() => {
    loadSequence.current++;
    setAccount(previous => previous ? {...previous, giftRecipients: []} : null);
    setBeneficiaryId("");
    setAcknowledged(false);
  }, []);
  const watch = useFamilyUpdates(role === "parent" ? accountId : undefined, clearRecipients);
  const attempt = useRef<SavedCheckoutAttempt | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      let persisted: SavedCheckoutAttempt | null = null;
      let persistenceError = "";
      try {
        persisted = readBillingCheckoutAttempt(
          window.sessionStorage,
          accountId,
        );
      } catch (err) {
        persistenceError = errorLabel(err);
      }
      const [nextCatalog, nextAccount] = await Promise.all([
        request<Catalog>("/api/billing/plans", "GET", undefined, {
          timeoutMs: 20_000,
        }),
        request<AccountBilling>("/api/billing", "GET", undefined, {
          accountId, timeoutMs: 20_000,
        }),
      ]);
      let issue: "unavailable" | "retry" | null = null;
      const detailErrors: string[] = [];
      const detailIds = [
        ...new Set(
          [returnOrderId, persisted?.orderId].filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ];
      await Promise.all(
        detailIds
          .filter((id) => !nextAccount.orders.some((order) => order.id === id))
          .map(async (id) => {
            try {
              const reply = await request<{ order: PublicBillingOrder }>(
                `/api/billing/orders/${id}`,
                "GET",
                undefined,
                { timeoutMs: 20_000 },
              );
              nextAccount.orders.unshift(reply.order);
            } catch (err) {
              if (err instanceof ApiError && err.status === 404) {
                if (id === returnOrderId) issue = "unavailable";
              } else {
                if (id === returnOrderId) issue = "retry";
                detailErrors.push(errorLabel(err));
              }
              // A stale/foreign return reference never hides the buyer's own catalog or history.
            }
          }),
      );
      if (!mounted.current || sequence !== loadSequence.current) return;
      try {
        persisted = readBillingCheckoutAttempt(
          window.sessionStorage,
          accountId,
        );
      } catch (err) {
        persistenceError = errorLabel(err);
      }
      setCatalog(nextCatalog);
      setAccount(nextAccount);
      attempt.current = persisted;
      setSavedAttempt(persisted);
      setStorageIssue(persistenceError);
      setReturnIssue(issue);
      if (detailErrors.length) setError(detailErrors[0]);
      setPlanId(
        (previous) =>
          persisted?.planId ??
          (nextCatalog.plans.some((plan) => plan.id === previous)
            ? previous
            : ""),
      );
      setBeneficiaryId(
        (previous) =>
          persisted?.beneficiaryId ??
          (nextAccount.giftRecipients.some((child) => child.id === previous)
            ? previous
            : ""),
      );
    } catch (err) {
      if (mounted.current && sequence === loadSequence.current) {
        if (returnOrderId) setReturnIssue("retry");
        setError(errorLabel(err));
      }
    } finally {
      if (mounted.current && sequence === loadSequence.current)
        setLoading(false);
    }
  }, [accountId, returnOrderId]);
  useEffect(() => {
    if (role !== "parent" || watch.version) void load();
    else if (watch.failed) {setLoading(false);setError("Reconnecting to confirm sharing permissions…");}
  }, [load,role,watch.version,watch.failed]);

  const recipients = role === "parent" && watch.version ? account?.giftRecipients ?? [] : [];
  const returnedOrder = account?.orders.find(
    (order) => order.id === returnOrderId,
  );
  const savedOrder = account?.orders.find(
    (order) => order.id === savedAttempt?.orderId,
  );
  const canStartAnother = Boolean(
    savedOrder
      ? isTerminalBillingStatus(savedOrder.status)
      : savedAttempt?.rejectedBeforeCheckout,
  );
  useEffect(() => {
    if (!returnOrderId || returnedOrder?.status !== "pending") return;
    let active = true;
    let attempts = 0;
    let inFlight = false;
    const timer = window.setInterval(async () => {
      if (document.visibilityState !== "visible" || inFlight || attempts >= 20)
        return;
      inFlight = true;
      attempts += 1;
      try {
        const reply = await request<{ order: PublicBillingOrder }>(
          `/api/billing/orders/${returnOrderId}`,
          "GET",
          undefined,
          { timeoutMs: 10_000 },
        );
        if (active) {
          setAccount(
            (previous) =>
              previous && {
                ...previous,
                orders: previous.orders.map((order) =>
                  order.id === reply.order.id ? reply.order : order,
                ),
              },
          );
          if (reply.order.status !== "pending") void load();
        }
      } catch {
        // A quiet poll never changes financial state; the explicit refresh reports failures.
      } finally {
        inFlight = false;
      }
    }, 5_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [returnOrderId, returnedOrder?.status, load]);

  async function refreshOrder(id: string) {
    if (pending.current) return;
    pending.current = true;
    loadSequence.current += 1;
    setLoading(false);
    setRefreshing(id);
    setError("");
    try {
      const reply = await request<{ order: PublicBillingOrder }>(
        `/api/billing/orders/${id}/refresh`,
        "POST",
        {},
        { timeoutMs: 30_000 },
      );
      if (!mounted.current) return;
      setAccount(
        (previous) =>
          previous && {
            ...previous,
            orders: previous.orders.map((order) =>
              order.id === id ? reply.order : order,
            ),
          },
      );
      setNotice(billingStatusLabel[reply.order.status] + ".");
      await load();
    } catch (err) {
      if (mounted.current) setError(errorLabel(err));
    } finally {
      pending.current = false;
      if (mounted.current) setRefreshing(null);
    }
  }

  async function resumeOrder(id: string) {
    if (pending.current) return;
    pending.current = true;
    loadSequence.current += 1;
    setLoading(false);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reply = await request<{
        order: PublicBillingOrder;
        checkoutUrl: string | null;
      }>(`/api/billing/orders/${id}/resume`, "POST", {}, { timeoutMs: 20_000 });
      if (!mounted.current) return;
      setAccount(
        (previous) =>
          previous && {
            ...previous,
            orders: [
              reply.order,
              ...previous.orders.filter((order) => order.id !== reply.order.id),
            ],
          },
      );
      if (reply.checkoutUrl)
        window.location.assign(
          checkedCheckoutUrl(
            reply.checkoutUrl,
            reply.order.mode,
            window.location.origin,
          ),
        );
      else
        setNotice(
          "This checkout link is not available. Refresh the saved payment status and keep its order reference for billing support.",
        );
    } catch (err) {
      if (mounted.current) setError(errorLabel(err));
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function startAnotherPurchase() {
    if (pending.current || !canStartAnother) return;
    try {
      clearBillingCheckoutAttempt(window.sessionStorage, accountId, savedOrder);
      loadSequence.current += 1;
      setLoading(false);
      attempt.current = null;
      setSavedAttempt(null);
      setPlanId("");
      setBeneficiaryId("");
      setAcknowledged(false);
      setStorageIssue("");
      setError("");
      setNotice(
        "Choose the pass and recipient for your next purchase. Its term will run independently of existing passes.",
      );
    } catch (err) {
      setError(errorLabel(err));
    }
  }

  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      pending.current ||
      !catalog ||
      !account ||
      !acknowledged ||
      storageIssue ||
      savedOrder
    )
      return;
    const previousAttempt = attempt.current;
    const selectedId = previousAttempt?.planId ?? planId;
    const selected = catalog.plans.find((plan) => plan.id === selectedId);
    if (
      (!selected && !previousAttempt) ||
      !catalog.checkoutAvailable ||
      !account.checkoutAvailable
    )
      return;
    if (
      role === "parent" &&
      !previousAttempt &&
      !recipients.some((child) => child.id === beneficiaryId)
    )
      return;
    const chosen = {
      catalogRevision: previousAttempt?.catalogRevision ?? catalog.revision,
      planId: selectedId,
      ...(role === "parent"
        ? { beneficiaryId: previousAttempt?.beneficiaryId ?? beneficiaryId }
        : {}),
    };
    const payload = {
      ...chosen,
      billing: {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phoneNumber: phoneNumber.trim(),
      },
    };
    pending.current = true;
    loadSequence.current += 1;
    setLoading(false);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const reserved = await beginBillingCheckoutAttempt(
        window.sessionStorage,
        accountId,
        chosen,
      );
      attempt.current = reserved;
      setSavedAttempt(reserved);
      const reply = await request<{
        order: PublicBillingOrder;
        checkoutUrl: string | null;
      }>(
        "/api/billing/checkout",
        "POST",
        { ...payload, requestKey: reserved.requestKey },
        { timeoutMs: 30_000 },
      );
      if (!mounted.current) return;
      setAccount(
        (previous) =>
          previous && {
            ...previous,
            orders: [
              reply.order,
              ...previous.orders.filter((order) => order.id !== reply.order.id),
            ],
          },
      );
      if (reply.checkoutUrl && !previousAttempt)
        window.location.assign(
          checkedCheckoutUrl(
            reply.checkoutUrl,
            reply.order.mode,
            window.location.origin,
          ),
        );
      else if (reply.checkoutUrl)
        setNotice(
          "Your saved checkout is ready. Review its recorded total, then continue the same checkout.",
        );
      else
        setNotice(
          "Your order is recorded. Refresh its payment status before attempting another payment.",
        );
    } catch (err) {
      if (!mounted.current) return;
      const reserved = attempt.current;
      if (
        reserved &&
        err instanceof ApiError &&
        [400, 403, 409, 429].includes(err.status)
      ) {
        try {
          // A definitive rejection can release a never-created attempt only after
          // the authenticated order lookup confirms no order was created for it.
          const existing = await request<{ order: PublicBillingOrder }>(
            `/api/billing/orders/${reserved.orderId}`,
            "GET",
          );
          setAccount(
            (previous) =>
              previous && {
                ...previous,
                orders: [
                  existing.order,
                  ...previous.orders.filter(
                    (order) => order.id !== existing.order.id,
                  ),
                ],
              },
          );
        } catch (lookupError) {
          if (lookupError instanceof ApiError && lookupError.status === 404) {
            try {
              const rejected = rejectBillingCheckoutAttempt(
                window.sessionStorage,
                accountId,
                reserved.requestKey,
              );
              attempt.current = rejected;
              setSavedAttempt(rejected);
            } catch (storageError) {
              setStorageIssue(errorLabel(storageError));
            }
          }
        }
      }
      if (err instanceof ApiError) await load();
      if (err instanceof ApiError && err.status === 409) setAcknowledged(false);
      setError(errorLabel(err));
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const selectedPlan = catalog?.plans.find((plan) => plan.id === planId);
  const canCheckout = Boolean(
    catalog?.checkoutAvailable && account?.checkoutAvailable,
  );
  return (
    <div className={`cards-spaced billing-workspace ${styles.billing}`}>
      <SectionHeading
        action={<a className={styles.support} href="/help#contact-support"><CircleHelp size={16} aria-hidden />Billing support</a>}
        title={role === "parent" ? "Plans & gifts" : "Plans & billing"}
        description={
          role === "parent"
            ? "Review gift orders for students who approved your connection."
            : "Check your prepaid passes and payment history."
        }
      />
      <MyPlanPanel key={accountId} accountId={accountId} />
      <section className={`card ${styles.payment}`} aria-label="Payment details">
        <div className={styles.row}>
          <div className={styles.method}>
            <span><ShieldCheck size={21} aria-hidden /></span>
            <div>
              <h3>Payments</h3>
              <p>One payment in Egyptian pounds (EGP) through Paymob. No automatic renewal.</p>
            </div>
          </div>
          <a className={styles.support} href="/help#billing">Payment and refund help</a>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => void load()}
            disabled={loading || busy || Boolean(refreshing)}
          >
            <RefreshCw size={15} /> Refresh billing
          </button>
        </div>
        {catalog && !loading && !canCheckout && (
          <p className={styles.note}>Online payments are not open yet. You can still review past orders below.</p>
        )}
        {catalog?.mode === "test" && (
          <p className={styles.note}><strong>Test payments</strong> Test orders do not activate paid access.</p>
        )}
      </section>
      {loading && <p role="status">Loading your plans and payment history…</p>}
      {error && (
        <div className="notice" role="alert">
          <strong>Billing needs attention</strong>
          <p>{error}</p>
        </div>
      )}
      {storageIssue && (
        <div className="notice" role="alert">
          <strong>Saved checkout needs attention</strong>
          <p>{storageIssue}</p>
        </div>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {returnOrderId && (
        <section
          className="card"
          aria-label="Returned payment status"
          aria-live="polite"
        >
          {loading ? (
            <h3>Checking your payment</h3>
          ) : returnIssue === "unavailable" ? (
            <>
              <h3>Payment order unavailable</h3>
              <p className="muted">This reference is unavailable to this account. Check your payment history below.</p>
            </>
          ) : returnIssue || !returnedOrder ? (
            <>
              <h3>Couldn’t check this payment</h3>
              <p className="muted">Use Refresh billing to check the status before trying to pay again.</p>
            </>
          ) : (
            <>
              <h3>{billingStatusLabel[returnedOrder.status]}</h3>
              <p className="muted">
                {returnedOrder.planName} · {formatEgp(returnedOrder.amountCents)}
                {returnedOrder.mode === "test" ? " · Test order" : ""}
              </p>
              {returnedOrder.status === "pending" && (
                <p className="muted">Waiting for confirmation from Paymob. Refresh the order below to check again.</p>
              )}
              {returnedOrder.needsReview && (
                <p className="muted">Keep your order reference while this payment is under review.</p>
              )}
            </>
          )}
        </section>
      )}
      {savedAttempt && (
        <section className="card" aria-label="Saved checkout attempt">
          <h3>Saved checkout attempt</h3>
          {savedOrder ? (
            <>
              <p style={{ marginTop: 12 }}>
                <strong>
                  {savedOrder.planName} · {formatEgp(savedOrder.amountCents)}
                </strong>{" "}
                · {savedOrder.durationDays} days
                {role === "parent"
                  ? ` · For ${savedOrder.beneficiaryName}`
                  : ""}
              </p>
              <p className="muted" style={{ marginTop: 8 }}>
                {savedOrder.mode === "test" ? "Test ·" + " " : ""}
                {billingStatusLabel[savedOrder.status]}
              </p>
            </>
          ) : (
            <p className="muted" style={{ marginTop: 12 }}>
              {savedAttempt.rejectedBeforeCheckout
                ? "Checkout was not started. You can correct the details and retry this saved attempt, or explicitly start another purchase."
                : "This checkout attempt is retained in this browser. Retry the same request below or check its status before making another purchase."}
            </p>
          )}
          <p
            className="tiny"
            style={{ marginTop: 10, overflowWrap: "anywhere" }}
          >
            Order reference: {savedAttempt.orderId}
          </p>
          {savedOrder && !isTerminalBillingStatus(savedOrder.status) && (
            <p className="muted" style={{ marginTop: 10 }}>
              Keep this order reference until its payment is resolved. Refresh the status if confirmation is delayed; billing support can investigate an unavailable checkout.
            </p>
          )}
          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 16,
            }}
          >
            {savedOrder &&
              savedOrder.checkoutState === "ready" &&
              ["pending", "failed"].includes(savedOrder.status) && (
                <button
                  type="button"
                  className="btn primary"
                  disabled={
                    busy ||
                    Boolean(refreshing) ||
                    loading ||
                    !canCheckout ||
                    Boolean(storageIssue)
                  }
                  onClick={() => void resumeOrder(savedOrder.id)}
                >
                  {busy ? "Opening saved checkout…" : "Continue saved checkout"}
                </button>
              )}
            {savedOrder && (
              <button
                type="button"
                className="btn secondary small"
                disabled={busy || Boolean(refreshing) || loading}
                onClick={() => void refreshOrder(savedOrder.id)}
              >
                <RefreshCw size={14} />
                {refreshing === savedOrder.id
                  ? "Checking payment…"
                  : "Check saved payment status"}
              </button>
            )}
            {canStartAnother && (
              <button
                type="button"
                className="btn secondary"
                disabled={busy || Boolean(refreshing) || loading}
                onClick={startAnotherPurchase}
              >
                Start another purchase
              </button>
            )}
          </div>
        </section>
      )}
      {catalog && !loading && (
        <>
          {!savedOrder && (catalog.plans.length || savedAttempt) ? (
            <form
              className="cards-spaced"
              onSubmit={(event) => void checkout(event)}
            >
              <fieldset
                style={{ border: 0, padding: 0, minWidth: 0 }}
                disabled={
                  busy ||
                  !canCheckout ||
                  Boolean(savedAttempt) ||
                  Boolean(storageIssue)
                }
              >
                <legend style={{ fontWeight: 800, marginBottom: 16 }}>
                  Choose a one-time learning pass
                </legend>
                <div
                  className="grid"
                  style={{
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
                  }}
                >
                  {catalog.plans.map((plan) => (
                    <label
                      key={plan.id}
                      className="card"
                      style={{
                        cursor: canCheckout ? "pointer" : "default",
                        borderColor:
                          planId === plan.id ? "var(--lime)" : undefined,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: 12,
                          alignItems: "center",
                        }}
                      >
                        <input
                          type="radio"
                          name="billing-plan"
                          value={plan.id}
                          checked={planId === plan.id}
                          onChange={() => {
                            setPlanId(plan.id);
                            setAcknowledged(false);
                          }}
                          style={{ width: 18, height: 18 }}
                        />
                        <strong>{plan.name}</strong>
                      </div>
                      <p
                        style={{ fontSize: 26, fontWeight: 850, marginTop: 16 }}
                      >
                        {formatEgp(plan.amountCents)}
                      </p>
                      <p className="muted">
                        {plan.durationDays} days · One-time payment
                      </p>
                      <p style={{ marginTop: 12 }}>{plan.description}</p>
                      {plan.features.length > 0 && (
                        <ul
                          style={{
                            paddingLeft: 20,
                            marginTop: 14,
                            lineHeight: 1.9,
                          }}
                        >
                          {plan.features.map((feature) => (
                            <li key={feature}>{feature}</li>
                          ))}
                        </ul>
                      )}
                    </label>
                  ))}
                </div>
              </fieldset>
              {canCheckout && (
                <section className="card">
                  <h3>
                    {role === "parent"
                      ? "Your gift details"
                      : "Your billing details"}
                  </h3>
                  <p className="muted" style={{ margin: "8px 0 20px" }}>
                    {catalog.mode === "test"
                      ? "Use test details only. A confirmed test order will not start or extend a pass."
                      : "Enter payment details on Paymob. Each pass starts at payment confirmation and runs independently of any existing pass."}
                  </p>
                  {role === "parent" &&
                  !recipients.length &&
                  !savedAttempt ? (
                    <div className="notice">
                      <p>
                        Link a child and wait for their approval before sending a gift.
                      </p>
                      <button
                        type="button"
                        className="btn secondary small"
                        style={{ marginTop: 12 }}
                        onClick={onOpenConnections}
                      >
                        Manage child connections
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="form-grid">
                        {role === "parent" && (
                          <div className="field full">
                            <label htmlFor="billing-recipient">
                              Child receiving this pass
                            </label>
                            <select
                              id="billing-recipient"
                              required
                              disabled={busy || Boolean(savedAttempt)}
                              value={beneficiaryId}
                              onChange={(event) => {
                                setBeneficiaryId(event.target.value);
                                setAcknowledged(false);
                              }}
                            >
                              <option value="">Choose an approved child</option>
                              {recipients.map((child) => (
                                <option key={child.id} value={child.id}>
                                  {child.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                        <div className="field">
                          <label htmlFor="billing-first-name">
                            Payer’s first name
                          </label>
                          <input
                            id="billing-first-name"
                            autoComplete="given-name"
                            required
                            maxLength={80}
                            value={firstName}
                            disabled={busy}
                            onChange={(event) =>
                              setFirstName(event.target.value)
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor="billing-last-name">
                            Payer’s last name
                          </label>
                          <input
                            id="billing-last-name"
                            autoComplete="family-name"
                            required
                            maxLength={80}
                            value={lastName}
                            disabled={busy}
                            onChange={(event) =>
                              setLastName(event.target.value)
                            }
                          />
                        </div>
                        <div className="field full">
                          <label htmlFor="billing-phone">
                            Payer’s phone number, including country code
                          </label>
                          <input
                            id="billing-phone"
                            type="tel"
                            autoComplete="tel"
                            placeholder="+20…"
                            required
                            maxLength={24}
                            value={phoneNumber}
                            disabled={busy}
                            onChange={(event) =>
                              setPhoneNumber(event.target.value)
                            }
                          />
                        </div>
                      </div>
                      {selectedPlan && (
                        <p className="notice" style={{ marginTop: 20 }}>
                          <strong>
                            Total: {formatEgp(selectedPlan.amountCents)}
                          </strong>{" "}
                          · {selectedPlan.name} · {selectedPlan.durationDays}{" "}
                          days
                        </p>
                      )}
                      <label
                        style={{
                          display: "flex",
                          gap: 10,
                          alignItems: "flex-start",
                          marginTop: 18,
                        }}
                      >
                        <input
                          type="checkbox"
                          style={{ width: 18, height: 18, flexShrink: 0 }}
                          checked={acknowledged}
                          disabled={
                            busy ||
                            (!selectedPlan && !savedAttempt) ||
                            Boolean(storageIssue)
                          }
                          onChange={(event) =>
                            setAcknowledged(event.target.checked)
                          }
                        />
                        <span>
                          {savedAttempt
                            ? "I am retrying the same saved purchase. I will review its recorded total before continuing to payment."
                            : "I have reviewed the pass, recipient and total. This is a one-time payment with no automatic renewal; each purchase has an independent term."}
                        </span>
                      </label>
                      <button
                        className="btn primary"
                        type="submit"
                        disabled={
                          busy ||
                          (!selectedPlan && !savedAttempt) ||
                          !acknowledged ||
                          Boolean(storageIssue) ||
                          (role === "parent" &&
                            !beneficiaryId &&
                            !savedAttempt?.beneficiaryId)
                        }
                        style={{ marginTop: 20 }}
                      >
                        {role === "parent" ? (
                          <Gift size={17} />
                        ) : (
                          <CreditCard size={17} />
                        )}
                        {busy
                          ? "Preparing secure checkout…"
                          : savedAttempt
                            ? "Retry saved checkout request"
                            : catalog.mode === "test"
                              ? "Continue to test checkout"
                              : "Continue to Paymob"}
                      </button>
                    </>
                  )}
                </section>
              )}
            </form>
          ) : (
            canCheckout &&
            !savedOrder && (
              <section className="card">
                <h3>No passes available yet</h3>
                <p className="muted">
                  Check back when SAT Studio publishes its plans.
                </p>
              </section>
            )
          )}
        </>
      )}
      {account && (
        <div className={styles.records}>
          {role === "student" && (
            <section className="card" aria-label="Your learning passes">
              <h3><Ticket size={19} aria-hidden />Your learning passes</h3>
              {account.passes.length ? (
                <div className="cards-spaced" style={{ marginTop: 18 }}>
                  {account.passes.map((pass) => (
                    <div key={pass.orderId} className="settings-row">
                      <div>
                        <strong>{pass.planName}</strong>
                        <p>
                          {dateLabel(pass.startsAt)} – {dateLabel(pass.endsAt)}
                        </p>
                      </div>
                      <span className="pill">
                        {pass.mode === "test"
                          ? "Test pass"
                          : pass.active
                            ? "Active"
                            : pass.state === "active"
                              ? "Expired"
                              : pass.state === "suspended"
                                ? "Under review"
                                : "Revoked"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted" style={{ marginTop: 12 }}>
                  Confirmed passes for this account will appear here.
                </p>
              )}
            </section>
          )}
          <section className="card" aria-label="Payment history">
            <h3><ReceiptText size={19} aria-hidden />Payment history</h3>
            {account.orders.length ? (
              <div className="cards-spaced" style={{ marginTop: 18 }}>
                {account.orders.map((order) => (
                  <article
                    key={order.id}
                    style={{
                      borderTop: "1px solid var(--line)",
                      paddingTop: 18,
                    }}
                  >
                    <div className="section-head" style={{ marginBottom: 8 }}>
                      <div>
                        <strong>{order.planName}</strong>
                        <p>
                          {formatEgp(order.amountCents)} · {order.durationDays}{" "}
                          days
                          {role === "parent"
                            ? ` · For ${order.beneficiaryName}`
                            : ""}
                        </p>
                      </div>
                      <span
                        className={`pill${order.status === "paid" ? " green" : ""}`}
                      >
                        {order.mode === "test" ? "Test ·" + " " : ""}
                        {billingStatusLabel[order.status]}
                      </span>
                    </div>
                    <p className="tiny">
                      {dateLabel(order.createdAt)} · Order{" "}
                      <span style={{ overflowWrap: "anywhere" }}>
                        {order.id}
                      </span>
                    </p>
                    {order.refundedAmountCents !== null &&
                      order.refundedAmountCents > 0 && (
                        <p className="muted" style={{ marginTop: 8 }}>
                          Verified refund:{" "}
                          {formatEgp(order.refundedAmountCents)}
                        </p>
                      )}
                    {order.needsReview && (
                      <p className="muted" style={{ marginTop: 8 }}>
                        This order needs a billing review. Keep the order reference if you contact support.
                      </p>
                    )}
                    {(
                      [
                        "pending",
                        "failed",
                        "review_required",
                        "paid",
                        "partially_refunded",
                      ] as string[]
                    ).includes(order.status) && (
                      <button
                        type="button"
                        className="btn ghost small"
                        style={{ marginTop: 12 }}
                        disabled={busy || Boolean(refreshing) || loading}
                        onClick={() => void refreshOrder(order.id)}
                      >
                        <RefreshCw size={14} />
                        {refreshing === order.id
                          ? "Checking payment…"
                          : "Refresh payment status"}
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted" style={{ marginTop: 12 }}>
                You have no payment orders yet.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
