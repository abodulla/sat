# Phase 6 business and management

## Prepaid pass decision

Launch with two Egyptian-pound passes for individual SAT learners. Each is a one-time purchase with a term that begins on confirmed payment. A parent can buy a pass for a student with an approved connection.

| Pass | Term | Price | Included human feedback |
| --- | ---: | ---: | --- |
| SAT Feedback Pass | 30 days | EGP 499 | One written review of a completed SAT Studio practice exam. |
| SAT Feedback Pass Plus | 90 days | EGP 1,299 | Three written reviews of completed SAT Studio practice exams. |

Each review identifies two priority skills and gives the learner a seven-day practice plan. The standard pass lets a student try one review. The longer pass supports repeated review and costs about 13% less per review than buying the standard pass three times. The prices assume the operator can staff written feedback. Staff should confirm capacity, delivery commitments, fees, and published refund terms before opening sales.

The pass authorizes the beneficiary to request these human reviews during the paid term. Automated practice, exams, and the existing study tools continue under the current account permissions. The published benefit text and the verified pass support manual fulfillment. Admins should enter the catalog only when ready for merchant testing. Use `49900` and `129900` piastres for the respective prices and keep live checkout closed through staging validation. [Paymob setup](PAYMENTS-SETUP.md)

## Customer support

Set `SAT_SUPPORT_EMAIL` to the monitored address approved by the operator. Help displays the address and email action to signed-out users. Sign-in, workspace Help, and billing link to that section. The same mailbox can receive requests for paid feedback once sales are open.

1. Confirm that the mailbox receives and can reply to a test request from a separate account. Check that **View support contact** in Integrations opens the public support section.
2. For account cases, help the customer use the verification or password reset flows. Before disclosing private information or making an account change, verify that the requester is authorized. Keep passwords, verification links, and card details out of support messages.
3. For payment cases, match the buyer and SAT Studio order reference in Billing & Plans. Reconcile delayed or disputed status using the provider. Apply the published terms and record any provider action against the order reference.
4. For a paid review request, confirm the beneficiary, live pass state, expiry, and reviews already fulfilled before assigning the review. Request the learner's exam report or summary with their permission. Track the completed review against the order and send feedback to the learner through the approved channel.

## Hosted email verification

See the [staging setup](STAGING-SETUP.md) for branch deployment, isolated storage and initial administrator provisioning.

Configure `RESEND_API_KEY`, `SAT_RESET_EMAIL_FROM` for a verified sender, and `SAT_PUBLIC_BASE_URL` for the staging HTTPS origin. Set `SAT_EMAIL_TEST_RECIPIENT` to the authorized test inbox. Use staging accounts and storage. Integrations reports the effective email mode and whether the public support address is configured.

1. Sign in as the primary administrator and use **Integrations → Send delivery test**. The confirmation reports Resend acceptance. Verify receipt in the configured inbox and check the sender and the Resend delivery event.
2. Register a disposable account and confirm that sign-in requires verification. Request a resend and redeem the inbox-delivered verification link. Confirm sign-in on staging.
3. Request password recovery, redeem the inbox-delivered link, and confirm that the old password and previously issued sessions lose access. Check that the recovery link is single-use.
4. With separate disposable accounts, send parent and center consent invitations and resends. Confirm delivery, confirm that access remains pending until the appropriate person approves it, and revoke the connection at the end.

The delivery test can only send to the configured inbox and is limited to three attempts per hour. The local HTTP fixture verifies application requests and error handling. Hosted tests still need authorized staging storage, a verified sender and inbox access.

## Administrator and role workflows

Staff Approvals binds both decisions to the role, timestamp, and request ID shown in the queue. A competing approval, decline, or cancellation can change that request only once. An approval records the decision, account role, and audit entry in one conditional account write. Older queue entries use their existing role and timestamp and migrate in place on the next decision. Only the primary administrator can grant or edit administrator access.

Isolated checks cover instructor approval, classroom ownership, enrollment, materials, assessment submission, grading and feedback. Family tests cover student-approved progress access and separate assignment sharing. Center tests cover instructor consent, separate classroom management approval, enrollment disclosure, schedule and attendance, and revocation. Paymob fixtures cover EGP pricing, gifts, idempotent checkout, signed callbacks with provider inquiry, test/live separation, refund outcomes and pass state.

Before sales open, run these role workflows on staging and complete the merchant sandbox checks for the enabled payment methods using the published HTTPS callback. The fixture exercises the application entitlement rules. Merchant checkout, delivery to a hosted inbox, and a reply through the support mailbox need external service access. [Payment verification cases](PAYMENTS-SETUP.md)
