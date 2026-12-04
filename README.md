# Salapang Tailors v1.3

For Windows testing without sign-in, see [local testing](docs/LOCAL_TESTING.md)
and run `start.bat`. It migrates the standalone local SQL-test database and starts
the existing browser-demo website; those data stores are separate.

Salapang Tailors is a Next.js + Supabase tailoring-shop and inventory management system designed for deployment on Vercel. v1.3 adds stricter role-based access, editable account profiles, safer administrator-only custom-design creation, clearer design publishing, improved loading feedback, and consistent Liquid Glass-style floating dialogs without decorative gradients.

## Main features

- Integrated [Design Studio](docs/DESIGN_STUDIO_IMPLEMENTATION.md) at `/designs/studio`: UV-ready artwork, panel-image mapping, fabric repeats/solid color, shared 2D/3D layers, circle/square/rectangle logo cropping, local masks, private drafts, administrator review and publication. Apply `20261203_design_studio.sql` after the custom-request migration; private writes require the existing server-only Supabase writer credential.
- The [Design Studio UI revision](docs/DESIGN_STUDIO_UI_REVISION.md) adds a garment-first preview, beginner tools, phone editing sheets and progressive Advanced controls; it preserves the existing compositor, storage and review/order workflow.

- Email/password account creation, email confirmation, sign-in, password recovery, password update, local/global sign-out and TOTP authenticator MFA.
- Roles: `owner`, `admin`, `staff`, `customer`.
- Customer access is limited to customer-facing workflows: browse published designs, ratings/comments, place orders, view own orders, measurements, fittings, payments, and edit their own account profile.
- Staff access covers operational customers, measurements, orders, fittings, payment records and inventory movements.
- Admin/owner access adds design management, suppliers, inventory master data, review moderation and protected custom-design ordering.
- Owner access adds user invitations and role management.
- PostgreSQL Row Level Security plus server route guards. Menu visibility is never the only security control.
- Admin design flow: **Create design → save to database → publish → showcase in Designs**.
- Front/back design artwork, optional GLB garment files, Three.js/R3F 3D previews, XS–XXL selection, ratings and comments.
- Bulk jersey ordering for one design with per-jersey size, surname, jersey number and sex details.
- Customer and staff custom-design requests are accepted for the semi-automatic review workflow. Only approved catalog designs and protected owner/admin custom-design orders can proceed to checkout.
- Inventory ledger, suppliers, stock purchases/adjustments/reservations/releases/consumption, low-stock monitoring.
- Order tracking, production status history, fittings, recorded payments/refunds, reports and audit logs.
- Inline form validation, dynamic buttons, animated saving states and Liquid Glass-style modal/dialog surfaces.
- System-bounded Google Gemini AI help assistant for questions about using the shop.

## Stack

- Next.js 16 / React 19 / TypeScript
- Supabase Auth, PostgreSQL, RLS and Storage
- `@supabase/ssr`
- Zod
- Three.js / React Three Fiber / Drei
- Vercel

## 1. Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

On Windows PowerShell, if script execution blocks `npm.ps1`, use `npm.cmd` commands instead.

## 2. Environment variables

Copy `.env.example` to `.env.local`.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Server-only. Required only for owner user invitations.
SUPABASE_SECRET_KEY=
SUPABASE_SERVICE_ROLE_KEY=

NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false

# Server-only bounded help assistant. Never prefix this with NEXT_PUBLIC_.
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
```

Use the current Supabase **publishable key** when available. The legacy anon key field can remain blank. Prefer `SUPABASE_SECRET_KEY` for server-only owner invitation functionality; legacy projects may use `SUPABASE_SERVICE_ROLE_KEY`.

Never prefix a Supabase secret/service-role credential with `NEXT_PUBLIC_` and never commit a real secret to source control.

The optional AI help assistant uses a server-only Google Gemini API key. It receives a fixed Salapang Tailors help policy plus an allowlisted read-only context: published product names, categories, prices and sizes, and the signed-in customer's own order summaries. It cannot access other customers' records or change shop data. Create a key in Google AI Studio, set `GEMINI_API_KEY` in local/Vercel server environment variables, and redeploy or restart the app. The key must never be exposed as `NEXT_PUBLIC_GEMINI_API_KEY`.

### Cloudflare Workers AI design drafts

The semi-automatic custom-design foundation includes customer/staff request submission and a staff/admin-only server route at `/api/custom-design/generate`. It compiles structured design-request fields into a controlled prompt and calls Cloudflare Workers AI. Configure `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and optionally `CLOUDFLARE_AI_MODEL` as server-only variables. The Cloudflare token needs Workers AI permission and must never be prefixed with `NEXT_PUBLIC_`. The generated image is returned privately to the review UI; persistence, first approval, staff `.glb` upload, and second approval are the next workflow layer.

## 3. Fresh Supabase project

For a new Supabase project:

1. Create the project.
2. Open **SQL Editor**.
3. Run `supabase/setup_v1.3.sql` once.
4. Optionally run `supabase/seed.sql` for sample records.
5. Run `supabase/verify_v1.3.sql` and check the results.

`setup_v1.3.sql` installs the base schema, all v1.2 security/functionality changes, the v1.3 role/custom-design restrictions, and the jersey-details migrations through December 1, 2026.

### Upgrade an existing v1.2 database

If your v1.2 database is already installed, run only:

```text
supabase/migrations/20260913_v1_3_role_design_controls.sql
```

Then run:

```text
supabase/verify_v1.3.sql
```

If the v1.3 database is already installed, also run:

```text
supabase/migrations/20261129_bulk_jersey_details.sql
supabase/migrations/20261201_checkout_validation.sql
```

Back up important data before applying database migrations.

Apply the two jersey migrations in the order shown. If the November 29 migration is already installed, apply only the December 1 validation migration. It closes a database validation gap where an omitted `jersey_details` property could bypass the required details check. These migrations do not fill in missing details for historical orders.

## 4. Supabase Auth configuration

In **Supabase → Authentication**:

1. Enable Email authentication.
2. Keep email confirmation enabled for the deployed demo.
3. Set the production **Site URL** to:

```text
https://tailoring-beta.vercel.app
```

4. Add these redirect URLs:

```text
https://tailoring-beta.vercel.app/auth/callback
http://localhost:3000/auth/callback
```

5. Configure SMTP if you need reliable invitation, confirmation and recovery emails.
6. Consider Auth rate limits and CAPTCHA/bot protection before sharing the site widely.

New self-registered accounts are always created as `customer`. A client cannot request `staff`, `admin`, or `owner` through signup metadata.

## 5. Bootstrap the first owner

Create the first account normally, copy its UUID from **Supabase → Authentication → Users**, then run:

```sql
update public.profiles
set role = 'owner', updated_at = now()
where id = 'AUTH_USER_UUID';
```

Sign out and sign back in. Open **Account & settings**, enable an authenticator, and verify the session before sensitive administrator actions.

## 6. Role-based access

### Customer

Customers can access:

```text
/dashboard
/designs
/orders
/orders/new
/orders/[id]
/measurements
/fittings
/payments
/settings
```

RLS limits those records to the signed-in customer's own data, except published designs/reviews which are shared catalog content. Customer accounts cannot access customers management, inventory, suppliers, reports, audit logs, design administration or custom-design creation.

### Staff

Staff can manage customers, measurements, orders, fittings, payment records and stock movements, and can view reports/suppliers/inventory as allowed by the application policies.

### Admin

Admins receive staff capabilities plus design management, review moderation, inventory/supplier master management and administrator-only custom-design ordering. Sensitive design/storage actions require a verified authenticator session.

### Owner

Owners receive admin capabilities plus user invitations and role management.

## 7. Design creation and showcase flow

For an owner/admin:

```text
Designs
  → Create design
  → enter design details
  → upload front/back artwork
  → optionally upload a .glb garment
  → select available sizes
  → choose Published
  → Save design
  → design is stored in Supabase
  → published design appears in Designs catalog
```

The design-management page also shows saved designs and whether each one is Published or Archived. Published items are immediately available in the customer catalog after the database refresh completes.

Custom one-off designs open inside a Liquid Glass dialog instead of a separate creation page. The legacy `/designs/custom` route redirects administrators to that dialog.

## 8. Customer custom-design capability

Customers and staff can submit a custom-design request through `/designs/custom`. Requests remain private and are not published or converted into orders automatically. Staff can generate a private artwork draft through Cloudflare Workers AI, after which the approval and model-upload stages are required.

Direct custom-design ordering remains restricted in multiple layers:

- `/designs/custom` accepts requests but does not create a catalog design or order;
- design administration and publishing remain admin-protected routes;
- database trigger blocks unauthorized custom-design order items;
- `custom-artwork` Storage and final design actions remain protected.

`public.app_settings.customer_custom_designs_enabled` remains `false` for direct customer custom-order creation.

## 9. Storage

The installer creates these private buckets:

- `design-assets` — PNG/JPEG/WebP design artwork;
- `custom-artwork` — one-off custom artwork;
- `garment-models` — GLB 3D garment files.

Keep all three buckets private. The app uses authenticated RLS plus short-lived signed URLs from `/api/assets/...`.

## 10. Vercel deployment

Your production URL is:

```text
https://tailoring-beta.vercel.app
```

In **Vercel → Project → Settings → Environment Variables**, configure:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET_IF_USING_INVITES
NEXT_PUBLIC_APP_URL=https://tailoring-beta.vercel.app
NEXT_PUBLIC_DEMO_MODE=false
NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false
```

Use **Config** for `NEXT_PUBLIC_*` values and **Secret** for `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`.

After adding or changing environment variables, redeploy the project. In Supabase Auth, ensure the production Site URL and `/auth/callback` redirect exactly match the Vercel domain above.

## 11. Optional payment simulation

The application does not process real money. Demo payment simulation is disabled by default.

To enable it intentionally:

1. Run `supabase/enable_demo_payments.sql`.
2. Set `NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=true` in Vercel.
3. Redeploy.

Disable it again with `supabase/disable_demo_payments.sql` and set the environment variable back to `false`.

## 12. Validation before deployment

Run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

If all commands pass, push the project to your Git provider and redeploy Vercel.

## Main routes

```text
/dashboard
/designs
/designs/admin
/designs/custom       # customer briefs and private staff-generated draft review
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

The dress collection's implementation, asset coverage, rebuild steps, screenshots
and validation notes are in [docs/DRESS_COLLECTION.md](docs/DRESS_COLLECTION.md).

## Security notes

- Keep `.env.local` out of Git.
- Keep `NEXT_PUBLIC_DEMO_MODE=false` for the Supabase/Vercel deployment.
- Keep Storage buckets private.
- Use email confirmation and authenticator MFA for privileged accounts.
- Never expose the Supabase server secret/service-role key in browser code.
- Do not rely on hidden navigation items as authorization; v1.3 also uses server route guards, RLS, revoked direct writes and transactional database checks.
- Use demonstration data rather than sensitive real customer information when sharing a public demo.
