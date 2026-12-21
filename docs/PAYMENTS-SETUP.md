# Paymob Egypt payments

SAT Studio includes an opt-in Paymob hosted checkout workflow for administrator-configured EGP plan passes. The catalog starts empty. No production prices, merchant credentials, or successful payments are seeded. Existing account, exam, classroom, progress, and tool access remains unchanged.

The owner's launch decision is **prepaid passes**, with checkout kept closed until the owner has entered approved real prices and benefits. `PAYMOB_ENABLED=0` remains the example/default setting; creating a plan does not enable payments automatically.

The [Phase 6 operations guide](PHASE-6-OPERATIONS.md) records the two launch prices, their human review benefit, and the support process for fulfilling it.

This implementation records a verified purchase and its fixed-duration pass. The plan benefit text describes the administrator's actual offering; it does not create new premium tools or automatically enforce feature access. Configure only offerings the platform operator can fulfil. Any future feature restrictions need a separate product decision and explicit authorization checks.

## Before enabling payments

The platform operator must supply and verify all of the following:

1. An approved Paymob Egypt merchant account and payment integrations configured for EGP.
2. Matching test credentials, an API key for authenticated inquiry, the HMAC secret, and test integration IDs.
3. A stable public HTTPS SAT Studio origin that can receive Paymob POST callbacks.
4. Approved real plan names, prices, duration, service descriptions, and refund terms entered through the administrator billing workspace.
5. Successful merchant sandbox tests for every enabled payment method, including payment failure, delayed callbacks, duplicate callback delivery, inquiry, and supported refund/void outcomes.
6. Matching live keys and live integration IDs only after the merchant and application are approved for live payments.

The local automated fixtures exercise application behavior. They do **not** establish merchant activation, credential validity, settlement, live email delivery, or successful real-world payment processing. No actual provider request or payment is needed to run the isolated tests.

## Server configuration

Use server-side deployment secrets. Never prefix these variables with `NEXT_PUBLIC_`, paste their values into the plan catalog, commit populated environment files, or return them to the browser.

| Variable                 | Purpose                                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `PAYMOB_ENABLED`         | `1` enables new checkouts; the default is `0`.                                                                           |
| `PAYMOB_MODE`            | Explicitly `test` or `live`.                                                                                             |
| `PAYMOB_SECRET_KEY`      | Intention API secret for the selected environment.                                                                       |
| `PAYMOB_PUBLIC_KEY`      | Hosted checkout public key for the same environment.                                                                     |
| `PAYMOB_API_KEY`         | Server credential used to obtain an inquiry authentication token.                                                        |
| `PAYMOB_HMAC_SECRET`     | Secret used to verify transaction callback signatures.                                                                   |
| `PAYMOB_INTEGRATION_IDS` | Comma-separated positive integer integration IDs, all belonging to the selected environment and currency.                |
| `SAT_PUBLIC_BASE_URL`    | The application HTTPS origin, with no path, query, fragment, or embedded credentials. Also used by existing email flows. |

Missing or inconsistent settings disable checkout. The administrator can see the missing **variable names**, never their values. API calls have a timeout, disable redirect following, and do not log provider response bodies or payer details.

Setting `PAYMOB_ENABLED=0` stops new checkout creation. Keep the remaining credentials and callback route available so existing payments can still be verified. Disabling this switch does not cancel an intention that is already open at Paymob.

### Provider contract

The server creates an intention with `POST https://accept.paymob.com/v1/intention/`, using `Authorization: Token <secret key>`. Amounts are integers in the currency's minor unit; for EGP, the catalog stores piastres. The server takes amount, currency, duration, and benefits from its persisted plan snapshot, ignoring client-provided price or currency values.

The buyer supplies real first name, last name, and phone number; the server supplies the authenticated account email. No dummy address, phone, or identity fields are fabricated for production. If a particular merchant integration requires additional billing fields, add and validate them before enabling that integration.

The response's provider order ID and intention ID are stored privately. The browser receives the generated hosted checkout URL:

`https://eg.checkout.paymob.com/?publicKey=…&clientSecret=…`

The callback URL is:

`https://YOUR-APPLICATION-ORIGIN/api/billing/paymob/callback`

The return URL is the configured application origin with `?billingOrder=<internal-order-id>`. The application reads the stored order. **Redirect query parameters never mark an order paid, activate a pass, or change account permissions.**

## Plan and purchase behavior

- Administrators create and edit plans through a versioned catalog. An outdated catalog revision returns `409` so concurrent edits cannot silently overwrite a price.
- Only active plans are shown to buyers. The checkout request includes the revision the buyer viewed; a changed revision requires the current catalog to be reloaded.
- Each accepted checkout freezes its plan price, currency, duration, description, and benefits. Later catalog edits affect new orders only.
- Students purchase for their own accounts. Parents purchase only for a current student who has an approved parent consent connection. The server checks approval again immediately before creating the provider intention.
- A parent's purchase history remains theirs. The child sees their own pass, without the parent's payment record, provider identifiers, or billing details. Revoking a later progress-sharing connection does not transfer or erase an already purchased pass.
- A pass begins when a payment is first verified and runs for the configured number of days. Repeated callbacks do not extend it. An additional purchase starts its own independent term; terms are not automatically stacked.
- There are **no recurring charges or automatic renewals**. This workflow does not call Paymob's subscription APIs or save card tokens. A later purchase requires a new explicit checkout.
- Test orders retain their test label. Their pass projection always reports `active: false`, including after a successful test transaction.

## Order integrity and callback processing

A browser generates one UUID request key for a checkout attempt. The buyer ID and request key derive a deterministic internal order ID. The browser keeps that key and opaque selection identifiers in account-scoped session storage before submitting; payer names, phone numbers, emails, and provider secrets are not stored there. Reloads reuse the saved attempt. A new purchase requires an explicit action after a terminal order or a definite input/permission rejection that created no order. Storage failure blocks submission rather than losing the retry key. Repeating that key returns the existing order; changing its plan or beneficiary is rejected. A unique internal creation claim allows only the winning concurrent request to create the provider intention.

Buyer, beneficiary, and administrator indexes are saved before contacting the provider. The canonical order stores its transaction ledger and its single pass in **one atomic compare-and-set update**. A provider transaction ID is also bound to one internal order. This prevents duplicate callbacks, concurrent requests, or a lost write response from granting an additional pass.

The callback handler validates the documented SHA-512 HMAC with a constant-time comparison. Only signed fields enter the callback authorization and initial state classification. The provider order ID must match the stored order, and amount, currency, and integration ID must match its frozen checkout configuration. An unsigned `merchant_order_id` is never accepted as proof of ownership or used to redirect a callback to another order.

For a successful payment, the server additionally obtains an authentication token and queries Paymob for that transaction. The inquiry must match the same order and transaction, and its authenticated `is_live` value must match the order's mode. An unsigned callback `is_live` flag cannot make a test transaction confer live activity.

Only the standard standalone sale flow grants a pass automatically. Authorization-only, capture-child, and other parent/child transaction flows stay in review. Configure and test the intended standalone integration before launch; unsupported financial flows must not be advertised as implemented.

### States

| State                | Meaning and pass behavior                                                                                                                                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`            | An order or transaction awaits a final provider outcome; no initial pass is granted. Checkout link expiry alone does not mean payment failed.                                                         |
| `paid`               | A successful standalone payment was authenticated and matched. One fixed-duration pass is recorded.                                                                                                   |
| `failed`             | A signed or authenticated transaction reports failure, with no other successful or unresolved attempt that takes precedence; or a changed consent stopped checkout before the provider was contacted. |
| `partially_refunded` | Authenticated inquiry confirms a refund smaller than the transaction amount. The existing term remains active; it is not extended.                                                                    |
| `refunded`           | The authenticated cumulative refund equals the original transaction amount. The associated pass is revoked when no other valid paid attempt remains.                                                  |
| `voided`             | The signed or authenticated original transaction is voided. The associated pass is revoked when no other valid paid attempt remains.                                                                  |
| `review_required`    | A financial event cannot yet be confirmed safely or uses an unsupported flow. No initial pass is granted; an existing pass is suspended while the unresolved event remains.                           |

Successful duplicate attempts under one order are retained in the transaction ledger and flagged with `needsReview`; they do not create another pass or extend the term. The administrator should review any extra actual charge in Paymob. The application does not silently initiate refunds.

### Refunds and delayed events

Paymob's transaction HMAC covers the refund flag, but not the cumulative refund amount. The application therefore ignores callback refund totals and obtains the amount through authenticated inquiry. A confirmed partial refund keeps the term. A confirmed full refund revokes it. When inquiry is unavailable, the callback returns a retryable error and the order stays in review; an existing pass is suspended.

The last authenticated refund total remains an internal lower bound while a newer event awaits confirmation. A stale paid, pending, failed, or smaller-refund observation cannot restore refunded value or reactivate a fully refunded pass. No raw callback, card PAN, saved-card token, HMAC value, or payer phone number is retained in the order record.

Refund and void **initiation** are not implemented. An authorized merchant performs those actions in Paymob; SAT Studio observes supported outcomes through callbacks and inquiry. Available refund actions depend on the merchant integration and payment method.

## Recovery and operations

The buyer can refresh their own order to request authenticated inquiry. Administrators can reconcile a recent order or supply an exact provider transaction ID for an older ledger entry. Order/reference inquiry returns the latest transaction, so checking an older refund specifically requires its transaction ID or the corresponding callback.

If intention creation times out, the application cannot assume the provider rejected it. The saved order remains pending and no second intention is automatically created for the same request key. Refreshing can recover a transaction by the trusted internal reference. If the provider created an intention but no payment transaction exists yet, inquiry can still return no transaction; this does not fabricate a failure or a success. An administrator should inspect the merchant dashboard before the buyer starts a separate purchase attempt.

If a callback arrives before its provider-order mapping is durable, the endpoint returns `503` to request retry. Repeating the original checkout request repairs an already stored mapping; authenticated reconciliation can recover an ambiguous order. An unavailable storage backend also fails closed. Keep callback delivery/retry and merchant monitoring operational.

The administrator overview lists the 200 most recently indexed orders. Canonical orders are not deleted when they leave that recent list, and an administrator can reconcile an older order by its internal ID. Buyer and beneficiary indexes retain their history rather than truncating active passes. Each account has a conservative 1,000-order safety limit that blocks additional external checkout creation; plan archive/pagination maintenance before approaching that limit. One order retains at most 100 transaction attempts before requiring administrator maintenance. These limits protect the current storage model, and they must not be bypassed by deleting paid records or learner data.

Changing merchant accounts or secrets needs a migration plan for outstanding intentions and old callbacks. No automatic merchant migration, accounting export, subscription scheduler, refund initiation, dispute/chargeback handling, or settlement reconciliation is claimed by this implementation.

## HTTP contracts

All browser mutations require the existing same-origin check and `x-sat-request: 1`. Billing responses use `Cache-Control: no-store`. Errors use `{ "error": "safe explanation" }`; invalid input, unauthorized access, stale revisions, throttles, and unavailable dependencies use the appropriate `400`, `403`/`404`, `409`, `429`, or `503` status. Anonymous browser requests require sign-in and receive `401`.

| Route                                      | Contract                                                                                                                                                                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/billing/plans`                   | Signed-in catalog: `{revision, plans, checkoutAvailable, mode, currency}`. Only active plans, with no admin audit identity.                                                                                                    |
| `GET /api/billing`                         | Student/parent summary: `{orders, passes, giftRecipients:[{id,name}], checkoutAvailable, mode, currency}`.                                                                                                                     |
| `POST /api/billing/checkout`               | `{planId, catalogRevision, requestKey, beneficiaryId?, billing:{firstName,lastName,phoneNumber}}` → `{order, checkoutUrl}`. `checkoutUrl` may be null for a concurrent, expired, completed, or unresolved attempt.             |
| `GET /api/billing/orders/[id]`             | Buyer-only `{order}`. Reading never changes financial state.                                                                                                                                                                   |
| `POST /api/billing/orders/[id]/resume`     | Buyer-only, same-origin retrieval of `{order, checkoutUrl}` for an existing unexpired checkout. Rechecks parent consent, creates no new intention, and requires no retained payer details.                                     |
| `POST /api/billing/orders/[id]/refresh`    | Buyer-only, throttled authenticated inquiry → `{order}`.                                                                                                                                                                       |
| `POST /api/billing/paymob/callback?hmac=…` | Paymob POST transaction callback → `{received:true}` after verification/persistence. Unused `TOKEN` events are acknowledged and ignored without mutation. No session or browser origin check applies to the provider endpoint. |
| `GET /api/admin/billing/plans`             | Administrator catalog: `{revision, plans, configuration}`.                                                                                                                                                                     |
| `POST /api/admin/billing/plans`            | `{expectedRevision, plan:{id,name,description,amountCents,durationDays,active,features}}` → saved administrator catalog.                                                                                                       |
| `GET /api/admin/billing`                   | `{orders, configuration}`. Admin orders include buyer ID, provider order ID, and the minimal transaction ledger.                                                                                                               |
| `POST /api/admin/billing/reconcile`        | `{orderId, transactionId?}` → `{order}` after authenticated inquiry. This endpoint cannot manually set an order to paid.                                                                                                       |

The public order and pass types are defined in `lib/domain/billing.ts`. Provider keys, the stored checkout client secret, raw provider responses, and account credentials are absent from public/admin order projections. The checkout URL is returned separately only through the authenticated checkout workflow.

## Local verification

Run the focused fault and authorization tests with:

```sh
node --experimental-strip-types --test test/billing.test.ts test/billing-checkout.test.ts
```

For the project's isolated HTTP integration suite only, the following explicit overrides are supported:

```text
SAT_PAYMOB_TEST_MODE=isolated-http-fixture
SAT_PAYMOB_FIXTURE_URL=http://127.0.0.1:<fixture-port>
PAYMOB_ENABLED=1
PAYMOB_MODE=test
PAYMOB_INTEGRATION_IDS=9001
SAT_PUBLIC_BASE_URL=http://127.0.0.1:<application-port>
```

The fixture URL must be an HTTP origin with literal host `127.0.0.1`, an explicit port, and no path, credentials, query, or fragment. Fixture mode is rejected when `VERCEL` is set or mode is live. All provider keys are replaced with fixed isolated fixture values, so configured real credentials cannot be forwarded to a test server. The fixture hosted checkout is local and cannot be mistaken for a real Paymob payment. Never configure these overrides on a public deployment.

## Official references reviewed

Provider details were checked against the current official documentation on December 5, 2026:

- [Create Intention](https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention)
- [Unified Checkout redirection](https://developers.paymob.com/paymob-docs/developers/checkout-experiences/unified-checkout-redirection)
- [Transaction callbacks](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/transaction-callbacks)
- [Transaction callback HMAC](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback)
- [Authentication token request](https://developers.paymob.com/paymob-docs/developers/authentication-request-generate-auth-token-1)
- [Inquiry by transaction ID](https://developers.paymob.com/paymob-docs/developers/transaction-inquiry-apis/by-transaction-id)
- [Inquiry by order ID or merchant reference](https://developers.paymob.com/paymob-docs/developers/transaction-inquiry-apis/transaction-inquiry/by-order-id-or-reference)
- [Official transaction inquiry Postman collection](https://github.com/PaymobAccept/API-Postman-Collections/blob/main/Transaction%20Inquiry%20API.postman_collection.json)
- [Refund documentation](https://developers.paymob.com/paymob-docs/developers/manage-payment-apis/refund)
