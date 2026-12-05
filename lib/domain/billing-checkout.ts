import { isBillingOrderId, type BillingStatus } from "./billing.ts";

export type CheckoutSelection = {
  planId: string;
  catalogRevision: number;
  beneficiaryId?: string;
};
export type SavedCheckoutAttempt = CheckoutSelection & {
  version: 1;
  requestKey: string;
  orderId: string;
  /** Set only after a definite input/permission rejection and an owned-order 404. */
  rejectedBeforeCheckout: boolean;
};
export type CheckoutStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;
const prefix = "sat-studio:billing-attempt:v1:";
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
const storageKey = (accountId: string) => prefix + accountId;
const storageFailure = () =>
  new Error(
    "Your browser could not retain this checkout safely. Keep this page open and check payment history before trying again.",
  );

function selection(input: CheckoutSelection): CheckoutSelection {
  if (
    typeof input.planId !== "string" ||
    !/^[a-z0-9][a-z0-9-]{2,63}$/.test(input.planId) ||
    !Number.isSafeInteger(input.catalogRevision) ||
    input.catalogRevision < 0 ||
    (input.beneficiaryId !== undefined &&
      (typeof input.beneficiaryId !== "string" ||
        !input.beneficiaryId ||
        input.beneficiaryId.length > 200))
  )
    throw new Error(
      "Choose a valid plan and recipient before starting checkout.",
    );
  // Persist only opaque selection identifiers. Never persist names, emails, phone
  // numbers, card details, provider URLs or checkout client secrets.
  return {
    planId: input.planId,
    catalogRevision: input.catalogRevision,
    ...(input.beneficiaryId ? { beneficiaryId: input.beneficiaryId } : {}),
  };
}

export function readBillingCheckoutAttempt(
  storage: CheckoutStorage,
  accountId: string,
): SavedCheckoutAttempt | null {
  let serialized: string | null;
  try {
    serialized = storage.getItem(storageKey(accountId));
  } catch {
    throw storageFailure();
  }
  if (serialized === null) return null;
  try {
    if (serialized.length > 2048) throw new Error("Invalid saved checkout");
    const raw: unknown = JSON.parse(serialized);
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new Error("Invalid saved checkout");
    const saved = raw as SavedCheckoutAttempt;
    if (
      saved.version !== 1 ||
      !uuid(saved.requestKey) ||
      !isBillingOrderId(saved.orderId) ||
      typeof saved.rejectedBeforeCheckout !== "boolean"
    )
      throw new Error("Invalid saved checkout");
    return {
      ...selection(saved),
      version: 1,
      requestKey: saved.requestKey,
      orderId: saved.orderId,
      rejectedBeforeCheckout: saved.rejectedBeforeCheckout,
    };
  } catch {
    throw new Error(
      "The saved checkout could not be read. Your payment history is still available; check it before attempting another purchase.",
    );
  }
}

function persist(
  storage: CheckoutStorage,
  accountId: string,
  attempt: SavedCheckoutAttempt,
) {
  const key = storageKey(accountId),
    serialized = JSON.stringify(attempt);
  try {
    storage.setItem(key, serialized);
    if (storage.getItem(key) !== serialized) throw storageFailure();
  } catch (error) {
    // A storage shim may throw after a successful write. Only exact read-back
    // confirms that this same UUID will survive a reload.
    try {
      if (storage.getItem(key) === serialized) return attempt;
    } catch {}
    throw error instanceof Error && error.message === storageFailure().message
      ? error
      : storageFailure();
  }
  return attempt;
}

export async function beginBillingCheckoutAttempt(
  storage: CheckoutStorage,
  accountId: string,
  input: CheckoutSelection,
  nextRequestKey: () => string = () => crypto.randomUUID(),
): Promise<SavedCheckoutAttempt> {
  const chosen = selection(input);
  const reuse = (previous: SavedCheckoutAttempt) => {
    if (JSON.stringify(selection(previous)) !== JSON.stringify(chosen))
      throw new Error(
        "A different checkout is already saved. Check its status before starting another purchase.",
      );
    return persist(storage, accountId, {
      ...previous,
      rejectedBeforeCheckout: false,
    });
  };
  const previous = readBillingCheckoutAttempt(storage, accountId);
  if (previous) return reuse(previous);
  const requestKey = nextRequestKey().toLowerCase();
  if (!uuid(requestKey)) throw storageFailure();
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(accountId + ":" + requestKey),
  );
  const digest = [...new Uint8Array(bytes)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
  // Digest is asynchronous: another view may have reserved an attempt meanwhile.
  const concurrent = readBillingCheckoutAttempt(storage, accountId);
  if (concurrent) return reuse(concurrent);
  return persist(storage, accountId, {
    ...chosen,
    version: 1,
    requestKey,
    orderId: "sat_" + digest.slice(0, 40),
    rejectedBeforeCheckout: false,
  });
}

export function rejectBillingCheckoutAttempt(
  storage: CheckoutStorage,
  accountId: string,
  requestKey: string,
) {
  const saved = readBillingCheckoutAttempt(storage, accountId);
  if (!saved || saved.requestKey !== requestKey)
    throw new Error("The saved checkout changed. Reload your payment history.");
  return persist(storage, accountId, {
    ...saved,
    rejectedBeforeCheckout: true,
  });
}

export function isTerminalBillingStatus(status: BillingStatus) {
  return [
    "paid",
    "failed",
    "partially_refunded",
    "refunded",
    "voided",
  ].includes(status);
}

/** Called only from an explicit 'Start another purchase' action, never on reload or timeout. */
export function clearBillingCheckoutAttempt(
  storage: CheckoutStorage,
  accountId: string,
  order?: { id: string; status: BillingStatus },
) {
  const saved = readBillingCheckoutAttempt(storage, accountId);
  if (!saved) return;
  if (
    order
      ? order.id !== saved.orderId || !isTerminalBillingStatus(order.status)
      : !saved.rejectedBeforeCheckout
  )
    throw new Error(
      "Refresh the unresolved payment before starting another purchase.",
    );
  const key = storageKey(accountId);
  try {
    storage.removeItem(key);
    if (storage.getItem(key) !== null) throw storageFailure();
  } catch {
    try {
      if (storage.getItem(key) === null) return;
    } catch {}
    throw storageFailure();
  }
}
