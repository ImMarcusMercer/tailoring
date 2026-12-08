# Transaction and workflow audit

Reviewed and patched 8 December 2026. Scope: authenticated and guest boundaries; direct transactional RPCs and table grants; order creation and retries; receipts/refunds; production stages; customer links; inventory reservations, consumption and returns; fittings; Studio review/publication; request persistence; reports; and API failure handling.

This report describes the transaction audit before the subsequent role approval. The approved designer assignments and staff refund approval workflow are now implemented; see GUEST_ACCESS_AND_ROLE_PROPOSAL.md for that rollout. No hosted records, invitations, AI generation or live payment services were used.

## Findings and fixes

| ID | Impact | Verified gap | Patch |
|---|---|---|---|
| T01 | High | The brief table's insert policy checked the requester but accepted a caller-supplied approved status or generated output fields. A direct database client could bypass the form. | Column-level insert grants expose only submission fields; the policy requires the current requester, submitted status and no review/generated outputs. |
| T02 | High | New request IDs could record the same partial receipt repeatedly while staying below the order total. | Receipt/refund reference checks are serialized with the existing transaction lock and scoped to payment method and transaction type. Formatting whitespace, case and compatibility Unicode forms share a canonical reference key. Digital records require a reference. Raw reference text is retained for audit. |
| T03 | High | Refunding an active paid order allowed further production stages; only the initial paid stage and completion rechecked receipts. | Every forward production transition requires the full net amount. Cancellation remains possible. Repayment restores eligibility to continue. |
| T04 | High | Staff could replace an existing customer account link and expose that customer's historical orders to a different account. | Changing an existing account link requires admin/owner MFA in SQL. The staff edit form preserves the current link. Initial links still require an eligible customer/designer account. |
| T05 | High | An inventory return could create stock without any preceding consumption. Changing the unit on a stocked item also silently changed the meaning of the ledger. | Returns require the original order and cannot exceed consumed material less prior returns. Ledger-backed units cannot change. Reserved items cannot be deactivated. Release/return remain possible for previously inactive items. Quantity/currency precision is validated. |
| T06 | Medium | Reusing an order/payment/stock request ID with changed details silently returned success. | A private request journal binds successful new requests to their actor and complete command. Identical retries return once; changed intent or actor is rejected. Legacy IDs are compared against persisted fields. Journal writes roll back with failed operations. Browser demo transactions follow the same behavior. |
| T07 | Medium | A fitting ID could be reassigned to a different order, moving its history. | Existing fitting IDs retain their original order. Create a new fitting for another order. |
| T08 | Medium | Direct Studio RPC calls with a null expected revision bypassed SQL comparisons against the current revision. | Save, fitted-output preparation and publication reject null or negative revision tokens. Existing role, MFA, ownership and immutable-publication checks remain. |
| T09 | High | The application prepared fitted outputs and published in separate RPC transactions. Concurrent reviewers could interleave those calls. | The publish endpoint uses `studio_publish_prepared`, holding the draft lock across both operations in one transaction. Failure rolls back prepared outputs. Direct publication also validates trimmed metadata, required fields and currency precision. |
| T10 | Medium | A queued operational mutation could read its role before waiting on the transaction lock, then continue with an outdated role after demotion. | Role lookup occurs after acquiring the lock. A real concurrent demotion test confirms the queued staff action is denied. |
| T11 | Medium | Local brief submission returned a successful response without retaining the request. Hosted brief retries had no stable submission ID. | Local briefs persist per demo user in browser storage and show success only after the write. The demo API no longer invents a database record. Hosted submissions retain a client ID and compare existing intent, including unique-key races. Load/storage failures are shown. |
| T12 | Medium | Reports accepted reversed ranges, and UTC slicing put shop deadlines/receipts into the wrong Manila calendar day. | Shared Manila calendar-date handling, real calendar-date validation, invalid-range feedback and disabled report/export results until corrected. |
| T13 | Medium | Cancelled orders displayed a collectible remaining balance and promised pickup based only on the date. | Lists/details/payment choices show refund reconciliation instead. CSVs separate cancelled-order refunds from receivables. Pickup guidance depends on ready/completed status. Cancellation never claims to move money. |
| T14 | Medium | In the local demo, editing a hidden review restored its visibility; a supplied review ID could overwrite another review. | Edits preserve moderation state and reject a review ID belonging to another author/design. Hosted SQL already preserved moderation state. |
| T15 | Medium | Upload quota lookup errors were ignored, and metadata failure after uploading left an unreferenced object. Some JSON mutation endpoints lacked explicit origin/body bounds. | Quota lookup errors deny upload; failed metadata insertion attempts object removal. Brief/generation/assistant requests have origin checks and bounded bodies; external AI fetches have timeouts. |

The initial direct-database regression run reproduced eight groups of failures before the first patch. Subsequent publication and failure-handling checks extend that evidence. No existing transaction rows were rewritten to make tests pass.

## Implementation and migration

Apply these forward migrations in order after the guest/designer migration:

1. `20261209_transaction_flow_hardening.sql`
2. `20261209_transaction_reference_keys.sql`
3. `20261210_studio_publish_transaction.sql`

They are included in the fresh installer and applied to the separate local PostgreSQL database, with backups under `artifacts/local-db/backups/`. There are **17 applied local migration steps and zero pending**. Previously applied migration files were not edited. Hosted Supabase has not been migrated or deployed by this audit.

The new request journal is private and unavailable to anonymous/authenticated API clients. Existing historical orders, receipts, source assets and inventory movements remain intact. Legacy successful request IDs cannot recover input fields that were never stored; their persisted fields are checked rather than inventing an original payload. New requests have full intent/actor comparison.

The original low-level Studio RPCs remain available to MFA-authorized administrators for compatibility. The application publication endpoint uses the new atomic entry point; integrations should do the same rather than separately preparing and publishing.

## Verification

| Check | Result |
|---|---|
| Full unit/domain/database/static suite | **86 passed**, zero failures |
| Browser suite: existing demo, settings, operational smoke, guest and new transaction workflows | **25 passed**, zero failures |
| Real concurrent local PostgreSQL scenarios | **8 passed**: overpayment, excess refund, overselling, identical retries, changed retries, repeated receipt reference, queued-role demotion and atomic publication |
| Forward upgrade and fresh installer | Covered by database suites; patches also tested for safe reapplication |
| Local SQL smoke | Passed; verification transaction rolled back |
| ESLint, TypeScript and production build | Passed |
| Desktop/mobile UI | Checked guest previews, refund reconciliation, request persistence/storage failure and invalid report ranges |

The concurrency script creates isolated fixtures, records their IDs in an ignored local manifest and removes them in `finally`. The completed final run removed its fixtures and manifest. The publication race test checks transaction locking and the stored winning output references; it does not validate raster contents or garment fit.

Evidence is generated locally in ignored artifacts:

- `artifacts/transaction-audit-before.log` — reproduced failures before patching.
- `artifacts/transaction-full-unit.log` and `artifacts/transaction-targeted.log`.
- `artifacts/transaction-browser-final.log` — complete 25-scenario browser result.
- `artifacts/transaction-concurrency.log` — real PostgreSQL concurrent results and cleanup.
- `artifacts/transaction-lint.log`, `artifacts/transaction-typecheck.log`, `artifacts/transaction-build.log`.
- `artifacts/transaction-local-migration.log`, `artifacts/transaction-local-verify.log`, `artifacts/transaction-local-status.log`.
- [Cancelled-order refund screenshot](../artifacts/transaction-audit/cancelled-refund.png).

## Remaining limits and deployment work

- **Hosted verification is outstanding.** Apply all pending migrations before deploying this code, then verify independent customer/staff/admin sessions, live Auth/MFA, private storage and publication on the deployed environment. Browser demo checks and the local PostgreSQL compatibility database do not prove hosted service configuration.
- **Receipts are manually verified records.** The application does not establish that a bank/wallet/card transaction actually occurred or transfer a refund. Staff must verify external evidence. A receipt allocation model spanning multiple orders is not implemented; one reference cannot be credited repeatedly to different orders.
- **Historical anomalies are not silently corrected.** If earlier duplicates, refunds or stock returns exist on hosted data, reconcile them against real receipts/stock before changing records. These migrations prevent new bypasses and retain the audit trail.
- **Role-policy follow-up is implemented.** The user subsequently approved the role proposal. Staff refunds now require administrator approval, and designers receive assignment-scoped artwork access. See `GUEST_ACCESS_AND_ROLE_PROPOSAL.md` for the current policy and verification.
- **Inventory remains a manual ledger.** No automatic garment material consumption or bill of materials is implied. Inactive-item purchase/consumption still requires reactivation; returning used material is bounded by its recorded consumption.
- **Service abuse controls are limited.** Upload quota checks and per-process image-processing limits are not a distributed global rate limiter. Metadata-failure cleanup is attempted; a simultaneous storage outage can require later orphan reconciliation. AI services were not called during this audit.
- **Business scope is still a prototype.** Provisional fit charts, the jersey-specific item fields on non-jersey garments, review-queue discoverability and private bespoke checkout scope from the earlier readiness review are separate product limitations, not fixed by this transaction hardening.

This audit fixes the verified paths above; it is not a claim that every possible vulnerability has been eliminated.
