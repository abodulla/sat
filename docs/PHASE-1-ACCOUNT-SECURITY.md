# Phase 1 account and security verification

This review uses the development baseline `021ded68895078b0bfda747990e1e17da30b4d8a` and its synthetic SAT Studio accounts. The [security and infrastructure audit](./PHASE-7-SECURITY-INFRASTRUCTURE.md) remains the reference for provider configuration, storage retention, and operational recovery.

## Findings and changes

| Finding | Resolution | Regression coverage |
| --- | --- | --- |
| A browser tab could carry classroom or notification state across a session switch and load or submit using the current cookie. | Classroom lists, details, enrollment, assignments, membership changes, attempt writes, messages and notification state check the account context sent by their browser callers. The server derives identity and authorization from the session. A mismatched context returns HTTP 409 before any operation. | The isolated integration suite checks classroom enrollment, notifications, messages, assignment attempts and other account-bound requests with a mismatched context. It verifies the other student's notification state and message receipt. |
| Consent refreshes or actions could run with the active browser cookie after a different parent, center or student signed in. | The consent hook and center exports send the displayed account. The consent API checks that context before reading links, preparing an export, or processing an action. The existing consent and role rules still determine what can be shared. | Isolated checks cover stale-context consent reads and actions alongside the existing approval, withdrawal, revocation and limited disclosure journeys. |
| Opening a classroom message URL without app request verification could change read state. | Read receipts require the same-origin request marker used when opening a conversation in the app. Passive reads and previews leave unread state intact. | The same integration fixture checks passive reads, previews, verified thread opening and authorized reply persistence. |
| Origin validation compared host and port. | The request verifier compares the full HTTP origin, including protocol. Hosted ingress must communicate the originating protocol to Next.js and prevent direct access to the backend when a trusted proxy is configured. | Existing foreign-origin checks remain in place. The workspace preference regression also checks a mismatched protocol on the same host and port. |
| A stale restore request did not check its explicit account context. | Backup restores reject a mismatched account context before reading the snapshot. Account-scoped revisions and preview checksums continue to guard writes and preserve historical records. | The stale-tab regression covers restore. Separate recovery scenarios cover failed writes, revision conflicts, the preview checksum and exam-history preservation. |

## Account and privacy checks

- Registration checks cover required address ownership, rejected pre-verification login, verified sign-in and one-time verification. Recovery checks cover a failed account write, retry, concurrent redemption and rejected previous sessions.
- The production-mode fixture checks the session cookie's HttpOnly, Secure, SameSite, path and lifetime attributes. Storage-backed expiration and logout are exercised with separate disposable sessions. The local browser suite checks actual registration, inbox-link redemption, sign-in, sign-out and recovery through the application.
- Existing tests exercise the five roles, classroom membership, teacher ownership, scoped administrator privileges, student identity and private results, and parent and center consent. Snapshot, profile and workspace preference checks cover conflicting revisions, legacy normalization and private reads.
- Request size limits, structured validation and rate limits remain in place. Recovery throttling, database-probe limits and sanitized health errors have isolated fixture coverage. Browser-visible responses omit credential values and built-in answer keys. The production dependency audit runs in a dedicated Actions job.
- The account header rejects stale context when present on shared routes. Some legacy clients and direct downloads use the authenticated session alone. The header does not grant access or replace ownership checks.

## Hosted evidence pending

Local outbox, Redis, email, AI and payment fixtures exercise application contracts with disposable data. The target host still needs staged checks with approved credentials and test accounts for delivery to a real inbox, production-edge cookie and origin handling, configured AI models, private storage, monitoring, provider retention and an isolated restore drill. Keep paid checkout closed until the catalog and pricing are approved. Use the final phase report and its Actions run for the result and revision of the complete validation suite.
