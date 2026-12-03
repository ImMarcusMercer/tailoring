# Owner/admin publication: enum role fix

The production `private.current_role()` returns `public.user_role`, an enum.
The old publication guards used `coalesce(private.current_role(), '')`.
PostgreSQL resolves the empty literal as an enum value and raises
`invalid input value for enum user_role: ""`, even for a valid owner.

Apply **`supabase/migrations/20261204_studio_publish_role_fix.sql`** to the
Supabase database used by the deployed app, using its SQL editor or the normal
migration deployment workflow. This is a database function change; no app
redeploy is required. Retry publishing after applying it.

The additive migration replaces only the bodies of `studio_variant_atlases`
and `studio_publish`, using a null-safe boolean role check. It retains function
signatures, security-definer search paths, execute grants, owner/admin plus MFA
requirements, revision/approval checks, all 12 fitted-atlas ownership checks,
private originals, catalog snapshots and historical orders. Previously applied
versioned migrations are unchanged. The fresh installer has the corrected guards.

The regression fixture now uses the actual enum instead of a text stand-in.
It first reproduces the old error, applies the migration, denies customers and
missing roles, denies owners without MFA, and successfully publishes as an
MFA-verified owner. Administrator preparation, RLS isolation, immutable published
designs and pinned historical-order snapshots are also checked.

- [Regression test result](../artifacts/studio-publish-role-test.log)
- [Local migration result](../artifacts/studio-publish-role-local-migration.log)
- [Local migration status](../artifacts/studio-publish-role-local-status.log)
- [Local database verification](../artifacts/studio-publish-role-local-verify.log)

The fix is applied to the separate local PostgreSQL database. The hosted
Supabase database was not changed by this session; apply the migration there
to resolve the deployed owner-account error.
