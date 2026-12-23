# Phase 5 — student journey

Target: `dev-compined-workspaces`. Preserve the existing authentication,
role approval, workspace selection, entitlements and academic history.

## First increment: academic background

Student signup adds optional graduation year and SAT experience to the existing
SAT goals step. Both fields are editable in Profile & Settings. Registration
validates a bounded integer year and a closed experience enum on the server.
The existing private student-profile normalization preserves these fields
through workspace saves and backup imports. Legacy registrations and accounts
without either value remain valid. No scores, diagnostic attempts or estimated
outcomes are fabricated from self-reported experience. No new fields are
requested from non-student roles.

Unit and local-auth browser regressions cover registration validation, backward
navigation, persisted account data and the settings view. CI must pass before
this increment is accepted. Automatic deployment remains disabled.

## Second increment: starting point and planner handoff

The SAT goals step now offers an optional, explicitly self-reported previous
SAT result. A closed source list, valid calendar date, both section scores
and strict nested request validation protect the existing history model.
Skipping creates no score history. The dashboard continues to recommend a
real diagnostic when no question-level attempts exist, even after a score
has been reported. The primary study-plan action leads to the existing
review-and-apply planner; the weekly goal uses actual saved availability.
No schedule, diagnostic result or score forecast is generated without evidence
or learner approval. The registration and plan-preview tests cover this contract.

## Current implementation and evidence

See the [Phase 5 verification matrix](PHASE-5-ACCEPTANCE.md) for account changes, setup recovery, plan checks, role handoffs and local validation. The earlier notes below predate these changes. Official acceptance still needs the numbered requirement source. Hosted checks require separate authorization.

## Earlier follow-up list

- Secure, resumable registration and verified-account setup state.
- Expanded first-use experience after the diagnostic and a guided plan preview.
- Verify reported score and diagnostic handoff in hosted staging.
- Guided first-use checklist and plan-aware appearance/feature introductions.
- Role-specific first-use workflows, accessibility and full browser regression.
- Google authentication and hosted verification require owner-authorized provider setup.

No checkout activation, production migration or deployment is part of this work.
