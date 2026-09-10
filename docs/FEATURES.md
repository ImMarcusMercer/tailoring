# v1.2 implemented functionality

## Authentication and authorization

- Supabase SSR-compatible email/password sessions and verified JWT claims.
- Customer registration, email-confirmation callback, login, recovery, password update, local/global sign-out.
- `owner`, `admin`, `staff`, `customer` roles with server route guards and database RLS.
- TOTP authenticator MFA with AAL2 enforcement for privileged owner/admin mutations.
- Owner-only user invitations through a server-only elevated Supabase client.
- Profile self-service limited to display name and phone; users cannot self-promote roles.
- Same-origin protected invitation endpoint and hardened relative redirect sanitizer.

## Tailoring and orders

- Customers and linked Auth accounts.
- Reusable measurement profiles.
- Design catalog, size selection and screenshot-inspired Liquid Glass design dialog.
- XS–XXL proportion changes in the 3D preview.
- Custom front/back artwork flow.
- Order creation, customer/measurement linking, due dates, tailor assignment and printable order detail.
- Controlled production transitions, immutable history, cancellation/completion cleanup and order tracking.
- Fitting schedules, conflict protection, status and alteration notes.

## Designs and reviews

- Admin design creation/editing/publishing.
- Front/back image assets and optional GLB models.
- Private Supabase Storage with short-lived signed asset URLs.
- Ratings/comments, one review per account/design and owner/admin moderation.

## Inventory and suppliers

- Supplier management.
- Inventory master data.
- Stock purchase, reserve, release, consume, return and adjustments.
- Separate on-hand, reserved and available balances.
- Per-order reservation integrity and automatic remaining-reservation release when orders close.
- Low-stock monitoring and transaction ledger.

## Payments, reports and audit

- Manual receipt, refund and failed-attempt records.
- Overpayment/refund guards and payment-gated workflow stages.
- Optional database-controlled connected-demo digital payment simulation; secure default is disabled.
- Dashboard KPIs, due alerts, low-stock alerts and global search.
- Date-filtered reports and CSV export with spreadsheet-formula injection mitigation.
- Append-only application audit view for privileged users.

## UI/UX

- Liquid Glass-inspired translucent surfaces without decorative gradients.
- Responsive desktop/mobile navigation.
- Inline native validity feedback.
- Dynamic save/action button states and duplicate-submit prevention.
- Loading, empty and error states.
- Accessible dialog, form labels and keyboard/browser validation behavior.

## Deliberate limits

The system does not move real money. Automatic physically accurate 3D reconstruction from front/back photographs, arbitrary uploaded-model UV generation and photorealistic cloth simulation are not part of v1.2. SMTP reliability, a live Supabase project and production Storage behavior must be validated against the deployment's own Supabase configuration.
