# Tailoring Shop + Inventory Management System v1.2

`tailoring_shop_v1.2` is a Next.js + Supabase tailoring-shop demo with customer ordering, measurements, production tracking, inventory, suppliers, fittings, payment records, design reviews, reporting, audit logs, role-based authorization, MFA support, private asset storage, and an iOS Liquid Glass-inspired interface without decorative gradients.

The supplied sports-game reference is reflected in the design dialog: the large player area is an interactive garment preview, the game/day strip is the XS–XXL selector, and the social-media area is used for ratings and comments.

## Included functionality

- Supabase email/password authentication: sign-up, email confirmation callback, sign-in, password recovery, password change, local/global sign-out.
- Roles: `owner`, `admin`, `staff`, and `customer`.
- Server route guards plus PostgreSQL Row Level Security (RLS). Hiding a menu item is never treated as the authorization boundary.
- TOTP authenticator MFA. Privileged owner/admin mutations require an AAL2 session in connected mode.
- Owner-only user invitations using a server-only Supabase secret/service-role credential.
- Customers, linked customer accounts, reusable measurement profiles, orders, status history, tailor assignment, fittings and alteration notes.
- Design catalog, ratings/comments, review moderation, admin design publishing, front/back artwork, optional GLB uploads and interactive Three.js previews.
- Custom-design demo flow with front/back artwork saved into a user-owned private storage path.
- XS, S, M, L, XL and XXL design selection with visibly changing preview proportions.
- Inventory items, suppliers, stock-in, adjustments, per-order reservations, releases, consumption, on-hand/reserved/available balances and low-stock alerts.
- Manual payment/refund records plus an optional, explicitly controlled connected-demo payment simulator.
- Dashboard analytics, reports, CSV export, global search, audit logs and browser-demo JSON export.
- Inline HTML validation, dynamic save buttons, loading/error states and responsive Liquid Glass-inspired surfaces.

## Tech stack

- Next.js 16 / React 19 / TypeScript
- Supabase Auth, PostgreSQL, RLS and Storage
- `@supabase/ssr`
- Zod validation
- Three.js via React Three Fiber / Drei
- Vercel

## 1. Local installation

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

On Windows PowerShell, if script execution blocks `npm.ps1`, use `npm.cmd`.

## 2. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from your Supabase project.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Server-only. Needed only for owner invitation/provisioning.
SUPABASE_SECRET_KEY=
SUPABASE_SERVICE_ROLE_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false
```

Use the current Supabase **publishable key** when available. `NEXT_PUBLIC_SUPABASE_ANON_KEY` is included only for legacy projects. For the invitation endpoint, prefer a current server **Secret Key**; legacy projects can use the `service_role` key. Never prefix an elevated key with `NEXT_PUBLIC_`, commit it, expose it to browser code, or paste it into client-side settings.

`NEXT_PUBLIC_DEMO_MODE=true` bypasses Supabase and stores data in that browser's `localStorage`. This is useful for an isolated UI demo but is **not** an authorization boundary. Keep it `false` on any deployment where you want to demonstrate real authentication/RLS.

## 3. Supabase database setup — fresh project

For a new/empty Supabase project, the simplest route is:

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run `supabase/setup_v1.2.sql` once. It contains the base schema and all v1.2 migrations in order.
4. Optionally run `supabase/seed.sql` for sample designs, stock, customer and order data.
5. Do **not** re-run `setup_v1.2.sql` against an already-installed database; use migrations for upgrades.

The installer creates the tables, indexes, triggers, RLS policies, mutation RPC, audit infrastructure, private Storage buckets and the secure demo-payment switch. After installation, run `supabase/verify_v1.2.sql` to inspect RLS, bucket privacy, the payment switch, required functions and sensitive policies.

### Existing v1.1 database

If the database already has the v1.1 schema and these migrations applied:

```text
20260910_profile_permissions.sql
20260911_full_functionality.sql
```

run only:

```text
supabase/migrations/20260912_v1_2_security_auth.sql
```

Back up an existing database before applying a migration.

## 4. Supabase Authentication setup

In the Supabase dashboard:

1. Enable the **Email** auth provider.
2. Keep email confirmation enabled for a realistic demo/security test.
3. Set the Auth **Site URL** to your canonical application URL.
4. Add redirect URLs for both environments:
   - `http://localhost:3000/auth/callback`
   - `https://YOUR-VERCEL-DOMAIN.vercel.app/auth/callback`
5. If you use a custom production domain, add its `/auth/callback` URL too.
6. Configure SMTP if you need reliable production-like confirmation, recovery and invitation emails. The built-in email service is fine for development but should not be treated as production mail infrastructure.
7. For an internet-facing deployment, configure Supabase Auth rate limits and CAPTCHA/bot protection as appropriate for the demo audience.

New public registrations are always created as `customer` by the database trigger. Staff/admin/owner privileges are never accepted from sign-up metadata.

## 5. Bootstrap the first owner

Create/sign up the first account normally, then run this once in Supabase SQL Editor using that Auth user's UUID:

```sql
update public.profiles
set role = 'owner', updated_at = now()
where id = 'AUTH_USER_UUID';
```

You can find the user UUID in **Authentication → Users**.

After the first owner exists, sign in, go to **Settings**, enroll authenticator MFA, and verify the session. Owner/admin security-sensitive mutations use the JWT assurance level and require `aal2`.

## 6. Owner user invitations

The owner-only **Invite user** form needs a server-side elevated Supabase credential because it calls the Admin Auth API. Configure one of these in `.env.local` and Vercel:

```dotenv
SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET
```

or, for a legacy project:

```dotenv
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
```

The invitation API additionally verifies all of the following before using that credential:

- authenticated Supabase JWT claims;
- application role is `owner`;
- current session assurance is `aal2`;
- same-origin request protection;
- validated name/email/role payload.

The elevated key is imported only from a `server-only` module.

## 7. Storage requirements

No manual bucket creation is required when `setup_v1.2.sql`/the v1.2 migration is applied. It creates these **private** buckets:

- `design-assets` — PNG/JPEG/WebP, up to 1 MB;
- `custom-artwork` — PNG/JPEG/WebP, up to 1 MB;
- `garment-models` — GLB/octet-stream, up to 10 MB.

RLS restricts customer artwork to the uploader's UUID folder. Admin design/model uploads require owner/admin role plus AAL2. Published design assets/models are readable through authenticated RLS rules. The app then issues short-lived signed URLs through `/api/assets/...`; bucket URLs are not public.

## 8. Optional connected-demo digital payments

Payments are simulations/records only; this project does **not** charge a card, e-wallet or bank account.

For safety, connected-demo payment simulation is disabled in both the frontend and database by default. To demonstrate it on Vercel:

1. Run `supabase/enable_demo_payments.sql` in SQL Editor.
2. Set:

```dotenv
NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=true
```

3. Redeploy/rebuild the app.

Checkout can then simulate a successful **bank / e-wallet / card** payment. The database records it with `provider='demo'`, adds simulation metadata, and advances the order to `payment_received`. It never contacts a payment gateway.

Before using the project for anything beyond a demo, run:

```text
supabase/disable_demo_payments.sql
```

and set `NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false`.

## 9. Vercel deployment

1. Push the project to GitHub/GitLab/Bitbucket.
2. Import the repository into Vercel.
3. In **Project → Settings → Environment Variables**, add the same variables from `.env.example`.
4. Set `NEXT_PUBLIC_APP_URL` to the deployed origin, for example `https://tailoring-demo.vercel.app`.
5. Keep `NEXT_PUBLIC_DEMO_MODE=false` for the authenticated Supabase demo.
6. Add the deployed `/auth/callback` URL to Supabase Auth redirect URLs.
7. Redeploy after changing any `NEXT_PUBLIC_*` value because those values are compiled into the client bundle.

Do not expose `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` through Vercel client-side variables.

## 10. Authorization model

The hierarchy is:

```text
owner > admin > staff > customer
```

Typical access:

- **Customer:** published designs/reviews, own customer record, own measurements, own orders/items/history/fittings/payments, custom artwork owned by their Auth UUID.
- **Staff:** operational customer/order/measurement/fitting/payment/stock workflows and internal records.
- **Admin:** staff capabilities plus inventory master data, suppliers, designs/models, review moderation, reports/audit visibility where applicable.
- **Owner:** admin capabilities plus role changes and user invitations.

All business writes in connected mode go through the `public.atelier_mutate(jsonb)` security-definer RPC. Direct INSERT/UPDATE/DELETE privileges on operational tables are revoked from `anon` and `authenticated`. The function re-checks role, ownership, stock balances, payment limits, workflow transitions and privileged AAL2 requirements inside the database transaction.

Customers cannot promote their own profile: direct profile UPDATE is restricted to only `display_name` and `phone`; role changes go through the owner-only RPC.

## 11. Security checklist before sharing a demo

- Keep `.env.local` uncommitted.
- Keep `NEXT_PUBLIC_DEMO_MODE=false` when testing authentication/RLS.
- Use email confirmation.
- Enroll MFA on owner/admin accounts.
- Never expose an elevated Supabase server key to the browser.
- Confirm all three Storage buckets are private.
- Leave connected demo payments disabled unless intentionally demonstrating them.
- Use HTTPS (Vercel provides this automatically).
- Review Supabase Auth logs/database logs after permission tests.
- Use non-sensitive demonstration data only.

The app also sends CSP, HSTS in production, clickjacking, MIME-sniffing, referrer and browser-permission security headers from `next.config.mjs`. See `docs/SECURITY.md` for the concise threat/authorization model.

## 12. Validation commands

After installing dependencies:

```bash
npm run lint
npm run typecheck
npm run build
npm test
```

`npm test` runs zero-network static security regression checks. `npm run test:e2e` starts the app in isolated browser-demo mode and exercises the design reference dialog, XS–XXL selection and order-navigation smoke flow.

## Main routes

```text
/dashboard
/designs
/designs/custom
/designs/admin
/orders
/orders/new
/orders/[id]
/customers
/measurements
/inventory
/suppliers
/fittings
/payments
/reports
/audit
/settings
```

## 3D design strategy

The stable v1.2 strategy is **predefined/procedural garment geometry + front/back design assets**, with optional uploaded GLB garments. The user can rotate/zoom the model and changing XS–XXL adjusts model proportions. This is intentionally not described as automatic 3D reconstruction from two photographs; physically accurate reconstruction, cloth simulation and automatic arbitrary-GLB UV generation remain outside v1.2.

## Deliberate limits

- No real payment gateway or transfer of money.
- No payroll/accounting integration.
- No SMS gateway.
- No photorealistic garment simulation.
- Browser demo data is local to one browser/device.
- Production email delivery depends on the Supabase SMTP/Auth configuration you provide.
- Uploaded GLBs use their own existing materials unless you prepare UV/material mapping in the model.
