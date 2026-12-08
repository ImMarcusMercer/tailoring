# Guest access and approved role boundaries

Approved by the user and implemented 8 December 2026. Guest browsing, all five account roles, assignment-scoped designer permissions and administrator approval for staff refunds are implemented.

## Current implementation

Guests can browse published designs, prices, available sizes, visible reviews, finished cutouts and interactive 3D previews. Size/sex/lower-preview controls change only the view. Ordering, Studio editing, uploads, saved designs, review posting, AI tools, account pages and operational records require sign-in. Sign-in links retain the selected design/size and intended destination.

Guest access is an unsigned visitor state. The five account roles are **customer, staff, designer, admin and owner**. Customer/staff/admin/owner already existed. Designer has now been added to the application role schemas, database enum, owner assignment UI and invitation schema.

Designers retain their own customer workflows and can generate AI artwork and edit customer design work explicitly assigned by an administrator. Assignment includes only the relevant draft, revisions, artwork and specifications. Designers do not receive the general customer list, operational inventory, other customers' finances, review approval or publication. No existing users were reassigned automatically.

Staff refunds now require a matching administrator/owner approval. The verified refund is recorded separately after the money is returned. Administrator/owner approval and refund recording require MFA on the connected service.

## Approved role boundaries

| Capability | Guest | Customer | Staff | Designer | Admin | Owner |
|---|---|---|---|---|---|---|
| View published catalog, prices and previews | Yes | Yes | Yes | Yes | Yes | Yes |
| Place orders and view personal customer records | Sign in | Own | Own + operational access | Own | Yes | Yes |
| Create/edit/save own Studio drafts; submit for review | Sign in | Own | Own | Own | Yes | Yes |
| Read/edit another customer's design work | No | No | Brief coordination under existing shop access | Assigned design work only | Yes | Yes |
| AI artwork generation | No | No | Keep existing access | Yes | Yes | Yes |
| Approve/reject and publish catalog designs | No | No | No | No | MFA required | MFA required |
| Set published prices and product availability | No | No | No | No | Yes | Yes |
| Customers, measurements, production orders and fittings | No | Own read/ordering workflows | Operational management | Assigned design specifications only; no general customer list | Yes | Yes |
| Record payments already received | No | View own | Yes | No | Yes | Yes |
| Authorize/record refunds | No | No | Request approval, then record the approved refund | No | Yes | Yes |
| Record stock movements | No | No | Yes | No | Yes | Yes |
| Inventory master data and suppliers | No | No | Existing operational/read access | Relevant material options only if needed for a design | Manage | Manage |
| Financial reports and audit | No | No | Existing operational reporting; no audit administration | No | Yes | Yes |
| Invite users and change roles | No | No | No | No | No | MFA required; existing self/last-owner safeguards |

The approved role model gives designers artwork responsibilities without operational or publication privileges. Admin/owner assign or revoke access on each draft. Assignment metadata is stored outside the editable document, with an audit event. Row/source policies enforce the assignment.

Staff submit a refund request containing order, amount, method and reason. Admin/owner approve or reject it with MFA. An approved request can be recorded once, for the original requester and exact approved order/amount/method. Admin/owner may revoke an unused approval with a reason. Approval does not move money. Existing staff AI generation is preserved.

## Public data and asset access

- `/api/catalog` exposes a whitelist of published product fields and visible reviews. It omits profile/account records, author identity, order data, editable documents, request IDs and internal draft IDs.
- The database `guest_catalog()` read RPC selects published designs explicitly. It does not grant anonymous access to application tables.
- Anonymous storage reads are restricted to assets referenced by published catalog designs. Studio assets must be baked atlases; private originals and unreferenced/unpublished atlases are excluded.
- Storage buckets remain private. Guest artwork URLs use short-lived signed links and non-cacheable redirects. Existing signed-in source/history access follows its existing RLS policies.
- Unpublishing a design removes it from the public feed and prevents new guest asset access. Previously issued signed links remain usable until their short expiry.
- Client mutation guards provide feedback, and server authentication/database policies independently enforce access. Private API requests return JSON 401 instead of a sign-in HTML redirect.

## Local and hosted behavior

On a normal configured deployment, unsigned visitors automatically receive the guest catalog at `/` or `/designs`. They can use **Continue as guest** on the sign-in page. Unconfigured/unavailable catalog services show an error and retry path; production does not invent sample shop records.

The existing `start.bat` environment is an owner-only browser demo with an intentional authentication bypass. Its default behavior is preserved for existing local workflows. Open `/guest` or choose **Continue as guest** to preview the restricted guest experience. That selection uses a 24-hour HttpOnly browsing-preference cookie. A fresh browser context restores the normal local owner demo. This preference cookie is never an authentication credential.

Local guest preview shows the server's published sample catalog, not the owner's private browser-storage records. The shared Supabase public catalog uses published database records. The local PostgreSQL test database remains separate from the browser demo.

Apply `supabase/migrations/20261208_guest_catalog_designer.sql` after the existing Studio migrations on hosted Supabase, then deploy the application. The migration is applied to the separate local SQL-test database with an automatic backup. It adds no public write access and does not change existing user assignments or historical records.

## Designer safety implementation

Designer remains normalized to customer for operational RLS and transactional mutations. Explicit assignment policies add artwork access without promoting designers to staff. Revocation, reassignment or losing the designer role removes access to the customer job and originals. Previously downloaded files cannot be remotely erased; personally uploaded designer assets remain owned by that designer.

Application staff checks use an explicit staff/admin/owner allowlist. Designer uses personal customer navigation plus Assigned work in Studio home. Admin/owner use Shop design work and Assign design work in the editor Review step. Assigned specifications contain only the job details the administrator supplies; general inventory/customer/finance access is not added. Public signup still creates customers; invitations and role changes remain owner-only with MFA.

## Initial guest validation (before the approved role rollout)

Evidence and screenshots are stored under `artifacts/guest-*` and `artifacts/guest-mode/`.

Completed checks:

- Full unit/database suite: **70 passed**, zero failures.
- Existing order/profile/settings workflows plus guest and designer assignment browser checks: **15 passed**.
- Additional desktop/mobile run waiting for finished cutouts and the resized 3D model: **4 passed**.
- ESLint and TypeScript: passed.
- Local database smoke verification: passed; **14 applied migrations, zero pending**. Verification fixtures were rolled back.
- Production build and unsigned production browser checks with demo disabled: **4 passed**; the normal application build was restored afterwards.

Reviewed screenshots: [desktop catalog](../artifacts/guest-mode/local/catalog-1440.png), [mobile catalog](../artifacts/guest-mode/local/catalog-390.png), [desktop detail preview](../artifacts/guest-mode/local/details-1440.png), [mobile detail preview](../artifacts/guest-mode/local/details-390.png). Browser evidence is generated locally under the ignored `artifacts` directory.

- Anonymous catalog projection, sign-in return destinations, private-page/API denial and designer baseline permissions are covered by unit tests.
- Database tests check published-only catalog/reviews/assets, denial of original/unpublished assets, anonymous mutation denial, RLS even with broad default SELECT grants, unpublish behavior, and designer ownership/MFA/publication restrictions.
- Desktop/mobile browser checks cover view-only previews and sign-in prompts, preserved selected size, private URL denial, forged API writes, catalog data isolation and retry behavior.
- The isolated production verification runs with demo mode disabled and no service credentials. Public catalog UI data is mocked for rendering checks; a separate test checks the real unavailable-service response. Database permissions are exercised independently in PostgreSQL-compatible tests.
- `node scripts/check-guest-production.mjs` performs that production check and restores the normal production build afterwards. It does not call live AI services, send invitations or write hosted customer records.

Live anonymous catalog/storage delivery and independent role sessions on hosted Supabase still need verification after deployment. The role boundaries are approved and implemented; hosted rollout is outstanding.


## Approved role rollout

Apply `supabase/migrations/20261211_approved_role_boundaries.sql` after all earlier migrations, then deploy the application. It is included in the fresh installer and applied to the separate local database with a backup. There are 18 applied local migration steps and zero pending. Existing transactions and published orders are unchanged.

Design assignment: open **Design Studio > Shop design work > Open design > Review > Assign design work**, select a designer and enter job specifications. Designers find these jobs under **Assigned work**, edit them and resubmit. Editing approved work invalidates that approval. Publication remains administrator/owner-controlled. Customers retain ownership and can see the shop's review note.

Refund workflow: open **Payments > Refund approvals > Request a refund** (also available on an order). Staff request approval; an administrator reviews it; the requester records the verified return of money using the approved entry and transaction reference. Competing approvals cannot reserve more than net receipts. Staff cannot change the approved amount, method, order or requester or consume the same approval twice. An unused approval can be revoked with an audit reason. An administrator's direct refund cannot spend money already allocated to another approved refund.

Validation evidence: `artifacts/roles-full-unit.log`, `artifacts/roles-browser.log`, `artifacts/roles-browser-regressions.log`, `artifacts/roles-concurrency.log`, `artifacts/roles-lint.log`, `artifacts/roles-typecheck.log`, `artifacts/roles-build.log` and `artifacts/roles-local-*.log`. Role-specific database tests exercise independent identities and MFA levels, source access and revocation, customer ownership, direct-write denial, refund authorization, approval matching and accounting limits. The real PostgreSQL concurrency checks include competing approvals and duplicate refund recording. UI screenshots are in `artifacts/approved-roles/`.

Browser validation uses isolated local demo contexts. It proves the administrator assignment/revocation and approval interfaces and persistence; role isolation is tested separately at the database layer. Live multi-account hosted sessions and live AI generation were not exercised. The demo remains separate from the PostgreSQL test database.

Completed rollout validation: **96 unit/database/static tests**, **31 browser scenarios** and **10 real PostgreSQL concurrency checks** passed. The updated help facts also passed four focused checks. ESLint, TypeScript and the production build passed. Local SQL verification passed and fixture data was removed or rolled back.

Reviewed screenshots: [designer assignment](../artifacts/approved-roles/designer-assignment.png) and [recorded approved refund](../artifacts/approved-roles/refund-approval.png). Revocation prevents future authorized reads; already downloaded files and previously issued short-lived signed URLs cannot be recalled immediately.
