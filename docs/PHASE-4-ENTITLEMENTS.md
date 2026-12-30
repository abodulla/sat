# SAT Studio entitlement contract

The contract lives in [lib/domain/entitlements.ts](../lib/domain/entitlements.ts). Phase 3 can import the feature IDs, workspace mappings, preference keys, and response types from that module. Workspace presentation and academic data keep their existing account-scoped storage.

## Authorization and eligibility

- Resolve the current role from the authenticated session before evaluating benefits. Staff, family and administrator permissions remain under the existing role and consent checks. A plan or grant can enable only features listed for that role. For classroom and organization data, the owning API first verifies ownership, enrollment, organization approval or consent as applicable.
- Use `WORKSPACE_FEATURES` to evaluate AI and Dynamic independently. Both are student experiences and share the same academic record. The workspace setting remains under `GET/PUT /api/account/workspace-experience` with its existing account header and expected-value check. A save checks eligibility first. Pass the account selection and `workspaces` to the [shared availability resolver](WORKSPACE-AVAILABILITY.md). The client may fall back only to an available, authorized mode. A Dynamic-only plan with AI explicitly denied keeps the recovery and access screen while Dynamic is disabled. Keep the saved choice so renewed access can restore it.
- An explicit active grant overrides the commercial benefit for that feature. A current plan benefit overrides the role baseline for that feature. An omitted benefit inherits the role baseline. A disabled benefit denies access even when the role baseline enables it. All three layers remain subject to role and scope requirements.
- The migration baseline preserves existing features by role, including both student experiences. The appearance controls integrated in Phase 3 remain available under the compatibility baseline. An administrator can restrict each group independently through a role baseline, pass version or platform suspension. The administrator can publish versioned pass benefits without entering prices. A plan version records its role eligibility, duration and benefits. Updating sales availability or publishing a new version preserves existing assignments to prior versions.

## Account APIs

| Request | Response or behavior |
| --- | --- |
| `GET /api/account/entitlements` | `EntitlementSnapshot` with per-feature decisions, plan status, workspace eligibility and effective preference values |
| `PUT /api/account/entitlements/preferences` | Send `{ expectedRevision, preferences }`. Each preference updates independently. Send `null` to clear a value. Returns the current preference revision and effective values. |
| `GET /api/account/plan` | Current assignment, assignment history, feature usage, latest active plans eligible for the session role and checkout availability |
| `GET/PUT /api/account/workspace-experience` | Existing selection contract with the server entitlement check on writes |

Account APIs require the existing `x-sat-account` context header. Mutations also require `x-sat-request: 1` and the existing same-origin check. These APIs derive the account from the session. Success responses use JSON with cache disabled. Entitlement failures use `{ error, code, feature?, usage? }`. The message is safe to display. Stable HTTP values are 400 for invalid request, 401 for missing authentication, 403 for role, scope or feature restrictions, 409 for a stale revision, 429 for an exhausted limit and 503 for unavailable storage. Existing route errors retain their previous compatibility shape.

Preferences are private per-account values. `accentColor` accepts a six-digit hex color. `componentShape` accepts `rounded`, `soft` or `square`. `animationLevel` accepts `reduced`, `standard` or `advanced`, with reduced-motion accessibility respected by the renderer. `dashboardLayout` is an ordered array of distinct section identifiers made up of lowercase letters, digits and hyphens, each beginning with a letter. When access changes, reads suppress ineligible values and storage retains them. A stale write must refresh its revision before retrying.

## Usage and lifecycle

A limit has an integer count and window. Day and month windows use UTC boundaries. Assignment windows end with the effective assignment. Omit a limit for unlimited access. A gated write or provider call reserves usage atomically before work starts. Per-attempt reservation prevents concurrent calls from spending the same remaining allowance. Business operations that require their own idempotency key retain it independently of usage accounting. A feature's catalog reads and status polls consume no allowance. A newly assigned pass has its own counters. Prepaid access begins at `startsAt` and expires at the exclusive `endsAt` timestamp. An upgrade or downgrade ends the previous assignment immediately and retains its historical version. Expiration falls back to the baseline and any separately active grants. Plan events never change scores, exam attempts, assignments, or classroom data.

Provider checkout remains disabled pending owner approval. Future verified payment activation will use a stable provider event or order reference, conditional writes, and an audit record. Recurring billing can issue new access periods through the same assignment lifecycle once it is approved.

The [operations guide](PHASE-4-OPERATIONS.md) covers the implemented APIs, the Phase 3 appearance adapter and existing hourly limits. The [feature inventory](PHASE-1-FEATURE-INVENTORY.csv) describes the existing role workflows.
