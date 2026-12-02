# Salapang Tailors v1.3 features

## Account and workspace settings

- Personal profile editing with validated names and optional phone numbers; saved names update navigation immediately. Demo profiles persist in browser storage; connected profiles persist in Supabase.
- Profile, security, preferences, owner user access, and administrator record exports have separate settings sections.
- Browser preferences for comfortable/compact layout, reduced animation, and high contrast apply immediately and persist per account on that browser.
- Email changes provide confirmation instructions; password updates clear password fields after success. Session sign-out and authenticator actions report service failures.
- Owner user management supports name/account-ID search, role filtering, and MFA-gated role changes.
- Personal profile downloads include only name, email, phone, and role. Administrator JSON record exports exclude authentication credentials and uploaded files.

Run `npm test` for account validation, domain behavior, database tests, and static checks. Browser settings tests are in `tests/settings.spec.ts`. Set `PLAYWRIGHT_PORT` to choose a development port, and `PLAYWRIGHT_CHANNEL=msedge` to use an installed Edge browser when needed. If a demo development server is already running, set `PLAYWRIGHT_REUSE_SERVER=true` to test against it; otherwise Playwright starts an isolated demo server.

## Customer experience

Customers can browse published designs, inspect the 3D preview, select XS–XXL sizes, read/post design ratings and comments, place an order, track their own order workflow, view their own measurements/fittings/payments, and edit their account profile and security settings.

Customers and staff can submit private custom-design requests at `/designs/custom`. Staff can generate a private image draft with Cloudflare Workers AI; approval, model upload, and final publishing remain gated workflow stages.

## Shop operations

Staff can manage customers, measurements, orders, production status, fittings, recorded payments and inventory movements. Owner/admin users receive additional management capabilities according to role.

## Design management

Owner/admin flow:

1. Open Designs → Create design.
2. Enter name, category, fabric, price and description.
3. Upload front/back artwork and optionally a GLB garment.
4. Select available sizes.
5. Publish or archive.
6. Save to Supabase.
7. Published designs appear in the customer Designs catalog.

One-off custom orders remain restricted to owner/admin accounts. Custom-design requests are separate from orders and do not become customer-visible designs until the approval workflow is completed.

## Interface

The interface uses translucent solid surfaces, backdrop blur, borders, depth and motion to evoke a Liquid Glass concept without decorative CSS gradients. Forms include inline validation, busy states, animated progress indicators and double-submission prevention.
