# Phase 4 plan and entitlement operations

Use the shared [entitlement contract](PHASE-4-ENTITLEMENTS.md) for feature IDs, preference keys, and Phase 3 integration. Each workspace uses the same authenticated account and commercial record.

## Configure a prepaid plan

Open **Billing & Plans → Feature entitlements** as an administrator. Create a plan with a stable ID, eligible account roles, a duration and a reason. Set a feature to **Standard** to inherit the role's baseline or explicitly enable or disable it for the plan. Only operations with a server-side usage meter accept quotas. Their periods are UTC days, UTC months, or the prepaid pass duration.

Publishing edited benefits creates the next immutable version. Existing assignments retain their original version and expiration. Use **Save availability only** to open or close a plan for new assignments. The plan remains in the audit and lifecycle history.

Standard access is configurable by role. The initial compatibility baseline carries forward existing learning features and both workspace modes. The four new customization controls require explicit access. If an administrator needs to suspend a feature across the platform, use **Platform feature availability**. A suspension applies to the role baseline, plan benefits and manual grants and leaves their configuration available for restoration.

Open an account using its exact email or account ID. Assign an active role-eligible plan as a manual assignment or promotion. Replacing a current plan ends the previous assignment immediately and starts the new version with separate pass-scoped counters. Ending an assignment and revoking a grant each require a reason. The account view lists assignment history, current and historical usage counters, access grants and audit events. Plan changes leave the customer's original academic records in place.

## Server checks and usage

| Operation | Feature | Metered event |
| --- | --- | --- |
| Student workspace selector | `workspace.ai`, `workspace.dynamic` | Eligibility check during the save |
| SAT exams and practice | `exams.full`, `practice.sets` | Full exam start, compact or individual-module start, or independent practice grading |
| Question Bank and teacher question authoring | `questions.bank` | Authored explanation retrieval or teacher-bank change |
| Tutor, Study Agent and lessons | `ai.tutoring`, `ai.explanations` | General tutoring or agent run, a lesson opening, a reviewed-question explanation or lesson feedback |
| Adaptive planning | `study.adaptive` | Private adaptive path request or a gated planning tool invocation |
| Instructor feedback analytics and student feature summaries | `analytics.advanced`, `mastery.recovery`, `study.vocabulary` | No usage meter |
| Detailed reporting | `reports.detailed` | Gradebook, family progress or center activity export |

The authenticated role is evaluated first. For scoped services the existing classroom, account or consent rules continue to authorize the specific resource. A platform suspension takes precedence over the account grant and plan. Metered requests use conditional writes to reserve a slot before serving the requested operation or calling an external provider. Provider attempts and export work can consume an allowance even if the response fails. Existing abuse limits remain independent. Metered reads reject cross-origin browser navigations before consuming allowance. Bookmarked, saved and already graded records remain readable through their normal historical views. Existing exam attempts remain resumable after a plan expires.

## HTTP endpoints

New account APIs use the authenticated session and require a matching `X-SAT-Account` header. State-changing and billable export requests also use `X-SAT-Request: 1` and the existing origin check. Responses use `Cache-Control: no-store`.

| Endpoint | Input or behavior |
| --- | --- |
| `GET /api/account/entitlements` | Role, current assignment, decisions with remaining allowance, both workspace permissions and effective preferences |
| `PUT /api/account/entitlements/preferences` | `expectedRevision` and a `preferences` patch. Null clears a field. |
| `GET /api/account/plan` | Current entitlement snapshot, account history with immutable plan versions, and the latest active plans eligible for the current role |
| `GET /api/account/learning-feature` | A student selects `feature=analytics.advanced`, `mastery.recovery` or `study.vocabulary`. Optional analytics filters are `range=all\|7\|30` and `source=all\|practice\|sat-exam`. |
| `POST /api/account/report` | Parent sends `studentId` for an approved child, while a center sends `{}` for currently shared aggregate activity. Returns `{ csv }`. |
| `GET /api/admin/commercial` | Revisioned catalog, role baselines, platform availability, metered IDs and audit history |
| `PUT /api/admin/commercial` | `expectedRevision`, `action` and `reason`. Actions are `publish-plan`, `set-availability`, `set-baseline` and `set-feature-availability`. |
| `GET /api/admin/commercial/account?id=…` | Administration view of assignments, usage, grants and audit for an exact account |
| `PUT /api/admin/commercial/account` | `accountId`, `expectedRevision`, `action` and `reason`. Actions are `assign-plan`, `end-plan`, `grant-feature` and `revoke-grant`. Assignments require the current `planId` and `planVersion`. |

Read the account or catalog revision again after a 409. The details of a restricted resource remain governed by its existing permission checks. Newly gated endpoints use the shared structured error body where they return an entitlement rejection.

## Storage and rollback

The engine uses the repository's existing private Redis, Blob and development file adapters. There is no SQL schema or backfill. Missing commercial keys read as an empty record and use the compatibility baseline. The versioned keys are `commercial:v1:catalog` and `commercial:v1:account:<account-id>`. Catalog configuration and its audit event share a conditional write. Assignments, plan endings, grants, counts and their account audit records use conditional writes against one account document. Preferences have their own revision. A plan ID and immutable version identify the configuration captured by an assignment. Storage failures fail closed for gated calls.

Before a hosted rollout, verify the selected provider's conditional-write behavior and export the private commercial namespace using the approved storage backup process. Rolling back code to the integration baseline stops the Phase 4 reads and writes. Retain the commercial records for audit and forward recovery. Existing user, school, consent, academic and billing keys require no migration. Reapply compatible code and recheck the catalog revision before resuming administration. Catalog and account records are bounded by the backing provider's document limits. Cross-account reporting and archival retention would require a separate indexed design at larger scale.

## Payments and Phase 3 integration

Checkout is off by default. The legacy Paymob adapter additionally checks `SAT_PREPAID_CHECKOUT_APPROVED=1` before issuing or resuming a hosted checkout URL. An isolated loopback fixture exercises the legacy order lifecycle. Existing authenticated inquiry and signed callback reconciliation continue to handle order status, duplicate provider events, refunds and receipts. The commercial plans defined here have no configured price, currency, payment provider mapping or renewal schedule.

A later integration can bind a verified paid order to an immutable commercial plan version and add a stable order-level activation key to the same conditional write that records the entitlement and audit event. Require a verified live payment, matching beneficiary, amount and immutable offer reference. Reconciliation can revoke or suspend its specific grant following the existing refund and void state model. Subscription renewals can issue later bounded periods using the same lifecycle.

Phase 3 can call the entitlement snapshot to resolve both workspace modes and effective personalization. The commercial server independently verifies eligibility, and the existing workspace selection endpoint retains its account and conflict rules. The existing student-side analytics, vocabulary, and mistake views still compute from the learner's own saved records. For commercial enforcement of those presentations, Phase 3 needs to consume the gated feature API and render the denial state while preserving the learner's academic history.
