# Project prototype readiness evaluation

Evaluated 4 December 2026 against the current repository and running local application. This is an assessment, not an implementation change. Existing business records, security policies and application behavior were left unchanged. Browser tests used isolated demonstration contexts; SQL smoke fixtures were rolled back.

## Verdict

**The system is sufficient for a controlled functional project demonstration.** It demonstrates substantially more than a static UI: clothing customization, draft persistence, review/publication, catalog selection, ordering, customer measurements, payment records, production stages, fittings, inventory, reports and audit history are implemented.

Readiness depends on what the presentation claims:

| Proposed claim | Assessment |
|---|---|
| A working tailoring-shop UI and workflow prototype, demonstrated by a presenter | Sufficient, with the limitations below disclosed. |
| A beginner-friendly general clothing ordering system | Conditional: the compulsory jersey fields on every garment need correction. |
| A shared, database-backed system used by independent customer/staff/admin accounts | Implementation is present, but this review's local demo does not prove that integration. A connected Supabase or full local Supabase demonstration is needed. |
| A private bespoke-design-to-order workflow | Incomplete as a direct customer path. The ordinary Studio route currently goes through approval and catalog publication before checkout. |
| A production-ready store with payment processing and manufacturing-accurate fitting | Not established. Payments are recorded/simulated, fit grading is provisional, and hosted service behavior was not verified here. |

No new feature family is necessary to make the prototype convincing. The highest-value work is making the existing customer/admin handoff coherent and ensuring the demonstration environment matches the claims.

## Main flow assessment

```mermaid
flowchart LR
  Customer --> Catalog[Published catalog]
  Customer --> Draft[Studio private draft]
  Draft --> Submitted[Submit for review]
  Submitted --> Review[Admin / owner review]
  Review --> Approved[Approved revision]
  Review --> Rejected[Rejected / changes needed]
  Rejected --> Draft
  Approved --> Publish[Publish fitted artwork]
  Publish --> Catalog
  Catalog --> Checkout[Checkout and item details]
  Checkout --> Payment[Recorded payment]
  Payment --> Production[Measurements and production stages]
  Production --> Fitting[Fittings and finishing]
  Fitting --> Ready[Ready and pickup / completion]
  Ready --> Records[Reports and audit history]
```

Inventory reservations, consumption and releases support the operational flow through manual ledger actions. The diagram's rejection loop needs clearer customer feedback in the UI. Submitting a design, approving it, publishing it and placing an order are separate actions.

### Published catalog to order

Catalog previews, size selection, checkout, independently editable quantity cards, existing/new customers, measurement selection, payment recording, status changes and reload persistence worked in the browser checks. The order retains its published Studio revision and fitted artwork snapshot.

The main domain mismatch is that a dress shirt, dress or trousers still goes through a section called “Jersey details” and must provide a jersey number. This is more than a label issue: `commandSchema` also requires the jersey-detail array for every order. A proper fix must keep per-item information mandatory where appropriate while making its fields garment-specific in both UI and database validation.

### Customer Studio to shop review

The editor and database support customer-owned drafts, submission, administrator review, approved publication and historical order snapshots. Existing Studio browser evidence covers real geometry and artwork, Modes A/B/C, logo/text editing, draft recovery, direct placement, safe style changes and catalog/order integration. Cross-account ownership and MFA rules are exercised by database tests.

The review process is difficult to discover. Studio home loads only the signed-in user's library. Administrators can access the broader draft list from the editor's **More design actions → Saved designs**, but there is no prominent submitted-design review queue. A new administrator could conclude that the customer's submission has disappeared.

Review notes also need a customer-facing read-only display. The review-note field is inside the administrator-only review section; customer draft cards expose status/revision but do not explain the rejection. These are workflow usability gaps, not evidence that the underlying approval RPC is missing.

### Separate design-brief requests

`/designs/custom` is a separate brief-submission workflow. Its authenticated Supabase branch inserts requests. In the local browser demo, POST returns a successful submitted request without storing it, while GET always returns an empty list. This was reproduced through both the API and the visible form. The page shows “Design request submitted” alongside “No design requests yet.”

Studio drafts use persistent IndexedDB storage and are a different flow. A presentation should not describe the separate local brief form as a completed persistent request workflow until that gap is resolved.

### Operations

The prototype has useful operational depth: customer/measurement records, payment/reference recording, overpayment/refund limits, sequential statuses, stock reservation constraints, fitting updates, reports and audit entries. These are adequate for a project demonstration of shop management.

Two business assumptions should be stated explicitly:

- The current status rules require the outstanding order amount to be fully recorded before moving to `payment_received`, which precedes measurements/production stages. If the shop starts production against a partial deposit, this rule needs agreement and adjustment.
- Inventory use is recorded manually against orders. There is no demonstrated automatic fabric bill of materials or cutting/consumption calculation from the 3D model.

## Findings to prioritize

| ID | Finding and evidence | Prototype impact | Recommended completion criterion |
|---|---|---|---|
| F1 | All garments require surname, jersey number and sex. Confirmed on a Classic Oxford dress-shirt checkout; UI and schema both enforce it. Sources: `components/OrderPages.tsx:349`, `lib/shop.ts:205`, checkout SQL migrations. | High for a general tailoring/clothing demonstration. | A dress/shirt/trousers order has suitable per-item fields; jersey orders retain number/name validation and one card per quantity. UI, command schema and SQL agree. |
| F2 | Studio home shows only owned designs; review is buried in the editor's saved-design list. Review notes are rendered only in the admin section. Sources: `components/StudioHome.tsx`, `app/api/studio/drafts/route.ts:12`, `components/StudioEditor.tsx:375`. | High for an independent customer-to-admin handoff. | Administrators can find submitted work directly, filter by status/owner, review it, and the customer can read the decision/note and revise safely. |
| F3 | Local brief submission reports success but is not retained. Sources: `app/api/custom-design/requests/route.ts:44` and `:61`; browser/API reproduction. | High if this page is included in the demonstration. | A successful submission is listed after reload in the chosen demo environment, or the page clearly states its non-persistent behavior before submission. |
| F4 | The local browser website and local PostgreSQL test database are separate. Local demo identity is always owner. Sources: `docs/LOCAL_TESTING.md`, `lib/current-user.ts:22`, `components/ShopProvider.tsx:65`. | A demonstration limitation, not proof that hosted integration is broken. | Verify a shared submission/order with independent customer, staff and admin sessions against a real Supabase backend. Restart/reload and verify persistence and isolation. |
| F5 | Studio's ordinary customer checkout requires a published catalog design. Private direct custom orders remain administrator-controlled. Source: `lib/shop.ts:640` and publication flow. | Scope-dependent. It matters if private bespoke ordering is a central project claim. | Either describe the prototype's publish-before-order process accurately, or add a separately authorized private approved-design order path. |
| F6 | Inverted report dates are accepted with no validation; UTC date slicing disagrees with Manila calendar dates before 08:00. Sources: `components/Insights.tsx:172`, `components/OrderPages.tsx:204`, `components/ShopNavigation.tsx:83`, `lib/shop.ts`. | Medium; can produce misleading reports/deadlines. | Reject start-after-end ranges and use one shop-calendar timezone consistently across UI and server rules. |
| F7 | Some documentation still describes older design permissions, design creation and demo behavior. | Medium for evaluation/report consistency. | Reconcile README, feature documentation, help guidance and the actual role/feature matrix before presenting the project. |

### Improvements that can follow the prototype

- Load data by page with server filtering/pagination. The application currently retrieves all permitted rows, in 1,000-row batches, into shared client state. This avoids truncation but is not a measured large-history scalability solution.
- Add a project-defined route error screen for unexpected rendering/profile-load failures. Ordinary data-load errors already have feedback, but no project `app/error.tsx` was found.
- Validate full keyboard/screen-reader use and performance on physical low-end phones. Software WebGL and responsive desktop browser checks do not certify those conditions.
- Confirm fit measurements, manufacturing outputs and source mannequin provenance before commercial/manufacturing claims. UV preview guides are not cutting patterns.
- Verify live Auth, email confirmation/recovery, MFA, private uploads, migration state and AI service failures on the actual deployed environment.

## UI/UX assessment

The main navigation, role-specific destinations, catalog previews, mobile checkout, clear primary buttons, Studio home, garment/style controls, contextual editing, undo/recovery, progress feedback and tutorials provide a reasonable prototype experience. The inspected mobile checkout fit the viewport. The earlier Studio evidence includes desktop and mobile screenshots with the fitted garments and editor outlines.

The largest usability problem is the handoff between modules: a customer submits in one place, the administrator must know a hidden path to review it, and the customer lacks a visible review explanation. Three design-related concepts also need consistent wording: Studio drafts, separate design briefs and public catalog designs.

The brief form additionally resets into visibly invalid required fields while retaining a green success message. It would be clearer to show a saved request/result state and defer validation until the next interaction.

AI help should remain supplementary guidance. Its recently corrected instructions explain Studio permissions, but neither a help response nor a generated image constitutes authorization, approval or a production-fit guarantee. Core ordering and shop operations do not require AI services.

## Verification performed in this evaluation

| Check | Result and scope |
|---|---|
| Full unit/domain/database/static suite | **65 passed, 0 failed**. Includes business invariants, checkout validation, RLS/roles, Studio publication and asset checks, and assistant guidance/payload tests. |
| Core browser suites | **13 passed, 0 failed** from `tests/demo.spec.ts` and `tests/smoke.spec.ts`, using installed Chrome and software WebGL. |
| Browser workflows covered | Catalog/details, single/bulk checkout validation, quantity retention, route/mobile navigation, customer/measurement persistence, order/payment/status persistence, stock constraints, reviews, CSV export, legacy artwork editing, custom admin checkout, failure destinations, fitting updates and simulated checkout. |
| Focused UI/API probes | Confirmed F1 and F3, inspected Studio home review discovery, confirmed inverted report range acceptance and mobile checkout width. |
| Production build and TypeScript | Passed on the installed Next.js 16.4.5. |
| Full ESLint | Passed. |
| Separate local PostgreSQL | SQL smoke test passed; 13 tracked steps applied with no pending migrations. Smoke fixtures rolled back. |
| Earlier Studio validation | The existing 31-scenario Studio/regression evidence and 78-dress asset coverage remain supporting evidence; this evaluation did not rerun every Studio test. See `DRESS_COLLECTION.md`. |

Passing tests do not mean every business requirement has been validated. F1 is a good example: tests currently enforce the existing jersey-specific rule even for non-jersey garments, so they pass while the general-clothing UX remains inappropriate.

Logs are in `artifacts/prototype-audit-*.log`. Findings and screenshots are in `artifacts/prototype-readiness/`:

- `findings.json`
- `dress-shirt-checkout.png`
- `mobile-checkout.png`
- `studio-home-review-discovery.png`
- `brief-success-without-persistence.png`
- `report-inverted-date-range.png`

No hosted customer accounts, SMTP service, payment processor or live AI provider was exercised during this evaluation. The assistant provider-response test is mocked and verifies the request/response contract, not the accuracy of a live model answer.

## Recommended demonstration and acceptance sequence

Prepare a small, realistic dataset with a jersey, a non-jersey garment, a submitted design, a reviewed design, a customer measurement profile, available fabric and orders at several production stages.

1. Show catalog selection and a Studio design with an uploaded logo/text and a fitted 3D preview.
2. Save, reload, edit and submit the draft. Show the exact route the shop uses to find it.
3. Approve and publish through an administrator account, then show the customer's decision/status and the published design.
4. Place an order with suitable garment-specific details and a measurement profile. Verify quantity 1 and multiple items.
5. Record a payment, reserve/consume stock, schedule/update a fitting and progress the order through the defined stages.
6. Show the customer's ready/pickup view, the preserved design revision, the report and audit history.
7. Show one safe failure: insufficient stock, invalid order details, an unauthorized record, or an unavailable optional AI service.

For a database-backed multi-user claim, execute this sequence using separate real customer/staff/admin sessions, not the local owner-only demonstration identity. Verify another customer's records stay inaccessible. Resolve F1–F4 as applicable to the declared presentation scope before independent user acceptance testing.
