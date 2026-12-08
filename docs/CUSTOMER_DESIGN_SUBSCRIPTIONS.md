# Customer design slots and demo memberships

Customer accounts get **four saved Studio designs**. Staff, designers, administrators and owners retain unlimited work slots. Published catalog browsing, customer orders, measurements and shop permissions are unchanged.

## Pricing

| Plan | Period | Base total | Discount tag | Demo price |
| --- | --- | ---: | --- | ---: |
| Premium 10 (10 slots) | Monthly | PHP 299.00 | 15% OFF | PHP 254.15 |
| Premium Unlimited | Monthly | PHP 499.00 | 15% OFF | PHP 424.15 |
| Premium 10 (10 slots) | Yearly | PHP 3,588.00 | 25% OFF | PHP 2,691.00 |
| Premium Unlimited | Yearly | PHP 5,988.00 | 25% OFF | PHP 4,491.00 |
| Permanent Unlimited | Once | PHP 999.00 | No discount | PHP 999.00 |

The final user instruction supersedes the earlier yearly prices. Yearly is base monthly price × 12 × 75%; monthly is base monthly price × 85%. Discounts are not stacked. Cards show the original price struck through and the discount tag; permanent access shows ONE TIME instead.

## Customer flow

- Studio home shows used capacity and only the current allowance's slots. More slots and unlimited capacity are behind the demo plan dialog.
- At capacity, New design and home Import open the upgrade dialog. Direct editor entry, duplication and import cannot bypass the save limit.
- The editor includes compact usage and an upgrade action. Settings → Design plans provides membership management.
- Choose Monthly or Yearly, choose a plan, then confirm **Activate demo plan**. The screen states that no payment is processed, no card information is collected and there is no automatic renewal.
- Monthly/yearly access starts on activation, ending one calendar month/year later, with month-end/leap-year clamping. Permanent demo access has no expiry. Activating another plan replaces the current demo period; there is no proration or invoice.
- End demo membership explicitly resets to Free immediately. Existing designs are retained even above the resulting four-slot limit; revisions remain editable, but no additional saved design can be created at capacity.

Every owned saved Studio draft counts, including submitted, rejected, approved and published statuses. Revisions do not consume more slots. Upper/lower garments count separately. A copied/imported document uses a slot when saved. Local browser recovery/archive records do not consume account slots. No historical draft, order or artwork is deleted by this change. Existing image/layer/upload/AI limits and role permissions still apply to premium customers.

## Enforcement and safety

`20261213_customer_design_memberships.sql` adds an owner-readable, client-write-protected demo membership table, self-service simulation RPCs and a quota trigger on `studio_drafts`. Membership activation/reset and draft insertion serialize through the existing business authorization lock. The trigger handles `INSERT ... ON CONFLICT` revisions without charging another slot and preserves pre-existing over-limit records. Enforcement reads the actual customer role rather than the conservative designer/customer RLS normalization.

The app checks capacity before expensive rendering/uploads; PostgreSQL is the authoritative limit for connected accounts. The local demo also checks new draft capacity inside the same IndexedDB write transaction, preventing concurrent tabs from taking the same final slot. Local membership state belongs to the demo user. Connected membership state is read from the authenticated API, not browser storage. Pricing/plan-cycle validation ignores client-supplied amounts/user IDs; API payloads reject these fields.

These entitlements are **explicitly simulated**, including for a connected prototype account. Customers can activate their own demo plan without a billing provider. This is not a paid subscription system: payment/order ledgers and payment providers are never called or changed. A real paid rollout would need verified billing events in place of the demo activation RPC.

## Local demonstration and hosted rollout

The migration is applied to the separate local PostgreSQL test database with an automatic backup: **20 tracked steps, zero pending**. Apply it after all earlier migrations on hosted Supabase before deploying these customer limits.

The default local demo persona remains owner. To inspect the customer wall, set the server-only `DEMO_ACCOUNT_ROLE=customer` and run the local launcher; `DEMO_ACCOUNT_ROLE=owner` restores the normal shop demo. This variable is ignored when `NEXT_PUBLIC_DEMO_MODE` is false and never changes a connected account's authorization.

## Validation

- 105 unit/static/database-suite checks passed, including exact discount calculations, month-end/leap-year expiry and role/expiry capacity semantics.
- Three customer browser workflows passed: four-slot wall and paid capacity, all displayed prices/tags, yearly and permanent activation, reset, reload, mobile layout, blocked fifth save, editing existing designs and two-tab final-slot contention.
- Dedicated local PostgreSQL checks passed: concurrent inserts, 10-slot and unlimited/lifetime limits, reset preserving 10 designs, existing revisions, expired plans, cross-account RLS, invalid cycles and role restrictions. Isolated fixtures were removed.
- Visual evidence: `artifacts/studio-membership/monthly.png`, `yearly.png`, `mobile.png`.
- Lint and production build passed. Hosted account sessions and real payment processing were not exercised; no payment processing is implemented by design.

Relevant code: `lib/studio-membership.ts`, `lib/studio-membership-browser.ts`, `lib/studio-store.ts`, `components/StudioMembership.tsx`, Studio home/editor, Settings, and `app/api/studio/membership/route.ts`. Reproduce SQL checks with `node --import tsx scripts/check-studio-memberships.mjs`. Run the customer browser suite with `DEMO_ACCOUNT_ROLE=customer` in the test server environment.
