# SAT Studio official launch

## Release record

The linked production project is `sat-studio-portfolio-next`. The selected canonical hostname is `sat-studio.com`. Vercel lists `sat-studio-portfolio.vercel.app` and `sat-studio-portfolio-next.vercel.app` as verified production aliases. Once the custom hostname is registered, assigned, and verified with HTTPS, set `SAT_PUBLIC_BASE_URL` to `https://sat-studio.com`. Confirm account links and any Paymob test callback and return URLs use the intended environment's hostname before routing traffic.

The existing production release is `main` at `c37ba92`. Record the release SHA, its check results, and the previous production deployment before changing the production target. See [staging setup](STAGING-SETUP.md) and the [beta release runbook](SAT-BETA-RELEASE-RUNBOOK.md).

## Public pages

The launch candidate includes `/pricing`, `/privacy`, `/terms`, and `/refunds`. Their copy reflects the current app and the instruction to keep Paymob in test mode. Set `SAT_SUPPORT_EMAIL` to the approved monitored address before launch so account and privacy requests reach the operator. Confirm provider disclosures and any applicable retention, age, or guardian requirements against the production operation.

## Pricing and checkout

The [Phase 6 offer](PHASE-6-OPERATIONS.md) lists the 30-day SAT Feedback Pass at EGP 499 for one written review and the 90-day SAT Feedback Pass Plus at EGP 1,299 for three. The pricing page labels these as planned offers and provides no purchase action. Keep Paymob in test mode. Verify sandbox checkout, signed callbacks, provider inquiry and refunds on staging. Opening live sales requires separate approval of sales terms, staff capacity and merchant configuration. See [Paymob setup](PAYMENTS-SETUP.md).

## Launch monitoring

- **Availability.** Check `/api/health` on the canonical origin. A successful readiness response must confirm storage is connected. Monitor errors in account verification, storage, tutoring and payment processing through Vercel and the relevant service.
- **Customer feedback.** Use the approved `SAT_SUPPORT_EMAIL` address surfaced on Help. Track signup, usability, content accuracy and checkout reports by category. Record the reported workflow, release SHA and resolution in the support system. Use order references for billing cases and keep student records and payment details out of shared logs.
- **Production verification.** Check the home page, `/robots.txt`, `/sitemap.xml`, a public page's canonical URL and the verified domain redirect. Repeat account and billing checks using the authorized operator workflow. Confirm a monitored destination for operational alerts. [Service monitoring and recovery](PHASE-7-SECURITY-INFRASTRUCTURE.md)
