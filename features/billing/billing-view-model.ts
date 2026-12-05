import type { BillingMode, BillingStatus } from "@/lib/domain/billing";

export const billingStatusLabel: Record<BillingStatus, string> = {
  pending: "Awaiting payment confirmation",
  paid: "Payment confirmed",
  failed: "Payment unsuccessful",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  voided: "Payment voided",
  review_required: "Payment under review",
};

export function formatEgp(amountCents: number): string {
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
  }).format(amountCents / 100);
}

/** Parse decimal currency without floating-point rounding or exponent notation. */
export function parseEgpAmount(value: string): number {
  const match = /^(0|[1-9][0-9]{0,6})(?:\.([0-9]{1,2}))?$/.exec(value.trim());
  if (!match)
    throw new Error("Enter an EGP price with no more than two decimal places.");
  const amount =
    Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (amount < 1 || amount > 100_000_000)
    throw new Error("The price must be between EGP 0.01 and EGP 1,000,000.00.");
  return amount;
}

/** Checkout destinations are server-issued; reject unrelated redirect hosts. */
export function checkedCheckoutUrl(
  value: string,
  mode: BillingMode,
  appOrigin: string,
): string {
  const url = new URL(value);
  if (url.username || url.password)
    throw new Error(
      "The payment link could not be verified. Refresh this order before continuing.",
    );
  if (
    url.protocol === "https:" &&
    url.hostname === "eg.checkout.paymob.com" &&
    !url.port
  )
    return url.href;
  const app = new URL(appOrigin);
  if (
    mode === "test" &&
    url.protocol === "http:" &&
    app.protocol === "http:" &&
    ["127.0.0.1", "localhost", "[::1]"].includes(app.hostname) &&
    url.hostname === app.hostname &&
    url.pathname === "/checkout"
  )
    return url.href;
  throw new Error(
    "The payment link could not be verified. Refresh this order before continuing.",
  );
}
