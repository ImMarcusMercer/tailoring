# Tailoring Shop v1.2 security model

This demo uses Supabase Auth as the identity provider, PostgreSQL RLS as the row-visibility boundary, and a single security-definer RPC (`public.atelier_mutate`) as the transactional write boundary. UI role checks are only presentation controls; sensitive authorization is repeated on the server/database side.

## Identity and sessions

- Connected mode uses Supabase SSR cookie sessions and verified JWT claims (`getClaims`) rather than trusting unverified client state.
- Public sign-up always produces the `customer` role through a database trigger.
- Password policy is enforced in the application; Supabase Auth settings should also be configured with appropriate password/rate-limit/CAPTCHA controls for the deployment.
- TOTP MFA is supported. Owner/admin mutations that change designs, inventory master data, suppliers, review moderation, or roles require `aal2`.
- The owner invitation endpoint requires an authenticated owner, AAL2, a same-origin browser request, validated input, and a server-only Supabase secret/service-role key.

## Authorization

Role order is `owner > admin > staff > customer`. RLS limits customer reads to linked customer/order/measurement/fitting/payment rows. Operational writes are revoked from normal API roles and performed through `atelier_mutate`, which re-checks the actor role and relevant invariants inside one PostgreSQL transaction.

The RPC validates order ownership, production-stage transitions, payment totals/refunds, stock availability/reservations, fitting constraints, design/review permissions, and owner-only role changes. A transaction-level advisory lock serializes balance-sensitive mutations for this demo implementation.

## Storage

`design-assets`, `custom-artwork`, and `garment-models` are private buckets. Customer artwork paths are scoped to the authenticated user's UUID. Privileged design/model uploads require owner/admin + AAL2. The app exposes authorized assets through short-lived signed URLs generated with the caller's authenticated Supabase session.

## Deployment rules

Keep `NEXT_PUBLIC_DEMO_MODE=false` for any shared authenticated deployment. Never expose `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in a `NEXT_PUBLIC_*` variable. Keep connected demo payments disabled unless explicitly demonstrating them. Use only non-sensitive demo data, HTTPS, email confirmation, MFA for privileged accounts, and configured SMTP/rate limits for production-like testing.

After database setup, run `supabase/verify_v1.2.sql` in SQL Editor and review that RLS is true for every listed table, all three storage buckets are private, and `demo_payments_enabled` is false unless intentionally enabled.
