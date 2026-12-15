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

## Remaining Phase 5 work

- Secure, resumable registration and verified-account setup state.
- Optional reported score baseline and entry to the existing real diagnostic.
- Reviewable initial study plan linked to the current planner and calendar.
- Guided first-use checklist and plan-aware appearance/feature introductions.
- Role-specific first-use workflows, accessibility and full browser regression.
- Google authentication and hosted verification require owner-authorized provider setup.

No checkout activation, production migration or deployment is part of this work.
