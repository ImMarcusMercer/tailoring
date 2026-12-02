# Salapang Tailors v1.3 security model

Authorization is enforced in layers: server route guards, PostgreSQL RLS, revoked direct operational writes, the `atelier_mutate(jsonb)` transactional RPC, Storage policies, and MFA requirements for sensitive administrator actions.

## Roles

- `customer`: published catalog + own customer/order/measurement/fitting/payment/profile data.
- `staff`: operational shop workflows.
- `admin`: staff capabilities plus protected management/design functions.
- `owner`: admin capabilities plus invitations and role assignment.

A new public signup is always a customer. Profile self-update privileges are limited to non-role fields.

## Custom designs in v1.3

Customer custom-order creation is disabled by default through `public.app_settings.customer_custom_designs_enabled=false`. Customers and staff may submit private request metadata, but requests do not create orders or published designs. A database trigger rejects unauthorized custom-design order items, generated drafts are kept behind authenticated request access, and final artwork/model publishing remains an admin-controlled action. Owner/admin custom uploads require an AAL2 authenticator session.

## Storage

`design-assets`, `custom-artwork`, and `garment-models` remain private. Assets are served with short-lived signed URLs only after authenticated access checks.

## Secrets

Only the Supabase URL and publishable/anon key belong in `NEXT_PUBLIC_*`. `SUPABASE_SECRET_KEY` and legacy `SUPABASE_SERVICE_ROLE_KEY` are server-only and must be stored as secrets in Vercel.
