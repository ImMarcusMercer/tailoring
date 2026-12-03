# System functionality and UI/UX audit

Audit date: December 1, 2026. Scope: local source, database migrations, automated workflows, and responsive browser behavior. The fixes below are in the working tree; no deployed database or website was changed.

The tested shop workflows operate locally after the fixes. Existing deployments still need the checkout validation migration. Live authentication, email delivery, and protected Storage uploads require a separate check with connected accounts.

## Findings fixed

| Priority | Finding | Result |
| --- | --- | --- |
| P1 | The fresh database installer omitted the jersey-details migration. New installations could accept orders without retaining their individual jersey details. | Added both jersey migrations to `setup_v1.3.sql`; tested fresh installation and migration upgrade paths. |
| P1 | An omitted `jersey_details` property bypassed the database array check because the SQL condition evaluated to NULL. | Added `20261201_checkout_validation.sql`; omitted, null, malformed, incomplete, and invalid details now fail. Existing historical records remain intact. |
| P2 | Checkout offered unavailable sizes and could initialize a jersey with a size the design did not support. | Each card offers the design's available sizes and uses an available fallback. |
| P2 | Form validity was checked before changes to quantity or customer selection updated the required controls. Adding a card could leave submission enabled; removing one could leave it disabled. Submission validation still blocked invalid orders, but the button state was misleading. | Recheck validity after the form renders its updated controls. Added quantity-change coverage and explanatory validation feedback. |
| P2 | Clicking a dialog's empty interior padding closed it and discarded the draft. Unmounting a dialog also lost keyboard focus. | Interior clicks preserve the dialog; Escape restores focus to the opening control. Verified with a draft in the design editor. |
| P2 | Review moderation discarded rejected save promises and provided no failure feedback. | Use the shared action handler for busy states and visible errors. Verified with simulated browser-storage failure. |
| P2 | Shared textarea fields ignored `minLength`, including design descriptions. | Forward minimum length to the textarea and show invalid styling consistently. Server/schema validation remains in place. |
| P2 | Custom-order checkout could continue using old artwork while replacement artwork uploaded. | Disable the custom form while an upload is in progress. |
| P3 | The mobile navigation remained expanded after choosing a destination. | Close it after navigation and expose expanded state and panel relationships to assistive technology. |
| P3 | Signup password help/error text became part of the input's accessible name; switching auth modes also changed the password input between uncontrolled and controlled. | Stabilized accessible names, linked help/error descriptions, and remounted the password field when changing modes. |
| P3 | The access-restricted page used an inconsistent brand mark. | Updated it to ST. |

The preceding order-form change also normalizes decimal quantities to whole items. Quantity 1 requires jersey details; larger quantities render one independently editable card per item. Three older workflow tests were updated to supply these required fields.

## Functionality coverage

| Area | Evidence |
| --- | --- |
| Catalog and design management | Open previews, choose sizes, publish uploaded artwork, persist designs, post reviews, and handle moderation failure. |
| Checkout | Single and bulk details, available-size constraints, quantity changes, existing-customer measurements, custom artwork, and simulated payments. |
| Orders and production | Persist across reloads, search, order-not-found recovery, payment prerequisite, and every production stage through completion. Database checks reject further status changes on completed orders. |
| Customers and measurements | Create and persist records; link measurements to orders. Database checks cover ownership and protected record deletion. |
| Inventory and suppliers | Create records, persist purchases, reject excessive reservations/consumption, and release reservations on cancellation. |
| Payments | Recorded receipts, balances, overpayment/refund limits, idempotent requests, and production payment requirements. Real payment processing is not implemented; the forms record received/refunded money. |
| Fittings | Schedule and update appointments; detect conflicting slots; retain alteration notes. |
| Reports and audit | Report CSV download and audit entries for operational mutations. |
| Settings | Profile persistence, navigation updates, preferences, personal exports, role changes, and mobile settings layout. |
| Permissions | Source route guards and role map; database tests for ownership, RLS, direct-write restrictions, privileged roles, and MFA requirements. Browser demo runs as owner, so it does not prove every role's live browser session. |
| Failure handling | Invalid browser data shows an actionable retry path; unavailable auth services and moderation failures show feedback. |

## UI/UX coverage

Checked dashboard, designs, orders, customers, measurements, inventory, suppliers, fittings, payments, reports, audit, settings, design management, order details, and checkout at 390px, 768px, and 1280px widths. None produced horizontal page overflow with the tested data. Design preview dialogs also fit their own widths.

Inspected screenshots of checkout and design previews on phone and desktop. Tested dialog Escape handling and focus restoration, mobile destination selection, required-field feedback, profile preferences, and error recovery. This is targeted accessibility coverage; screen-reader behavior and a complete WCAG evaluation were not assessed.

## Remaining findings

| Priority | Finding and impact | Next action |
| --- | --- | --- |
| P2 | Calendar-date logic mixes UTC strings with local presentation. Checkout defaults/minimums and overdue alerts use `toISOString().slice(0, 10)`; reports filter timestamp strings by their UTC date. For example, December 1 at 00:30 in Manila still has a November 30 UTC date. | Choose the shop's calendar timezone and apply it consistently to UI, domain rules, reports, and database date checks. Sources: `components/OrderPages.tsx`, `components/ShopNavigation.tsx`, `components/Insights.tsx`, `lib/shop.ts`, and the mutation SQL. |
| P2 | Workspace loading downloads all permitted table rows, including order history and audit records. The Supabase row limit is handled, but page-level server pagination is absent. Load time and memory growth are scalability risks inferred from the code; production load was not benchmarked. | Add route-specific queries, server filtering/pagination, and appropriate indexes before operating with large histories. Source: `components/ShopProvider.tsx`. |
| P2 | Unexpected rendering or profile-loading failures have no project-defined route error boundary. Ordinary data-load failures have a retry button, but an exception from `getCurrentUser` falls back to framework error UI. | Add a route error screen with the installed Next.js version's `retry` API and a safe destination. Source: `lib/current-user.ts`; no `app/error.tsx` is present. |
| P3 | Reports accept a start date later than the end date and quietly show an empty period. | Validate the range and explain the correction beside the filters. Source: `components/Insights.tsx`. |
| P3 (fixed December 2) | Design file previews created blob URLs without revoking old ones. | Added replacement/unmount cleanup in `components/DesignPages.tsx` during garment-preview remediation. |

## Required deployment step

For a database with the November 29 jersey migration already installed, apply:

```text
supabase/migrations/20261201_checkout_validation.sql
```

If the jersey migration has not been installed, apply `20261129_bulk_jersey_details.sql` first. New installations can use the updated `setup_v1.3.sql`. Run `verify_v1.3.sql`; `jersey_details_required` should be true and the `jersey_details` column should be JSONB.

## Final validation

| Check | Result |
| --- | --- |
| Browser suite using installed Chrome | 26 passed. |
| Unit, domain, database, and static checks | 24 passed. |
| Type checking | Passed. |
| ESLint | Passed, including the final signup/test changes. |
| Optimized production build | Passed on Next.js 16.3.4. |
| Patch whitespace check | Passed. |

New coverage is in `tests/ux.spec.ts` and `tests/checkout-database.test.ts`. Existing demo, settings, smoke, domain, account, and security suites were also run. Browser screenshots are generated under the ignored `test-results` directory.

## Live verification still needed

Use connected customer, staff, admin, and owner accounts to check confirmation/recovery emails, sign-in/out, MFA enrollment/challenge/removal, invitations, private artwork/model uploads, signed-URL expiry, and role-specific page access. Local database tests validate the SQL rules but do not exercise the hosted Auth/Storage services, SMTP configuration, or the deployed migration state.

The pre-existing changes in `tests/database.test.ts` were preserved.
