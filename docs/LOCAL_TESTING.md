# Windows local testing

Double-click `start.bat`, or run it from the project directory:

```powershell
.\start.bat
```

It checks Node/dependencies and port 3000, applies pending local SQL migrations,
then starts Next.js on `http://127.0.0.1:3000/designs/studio`. Ctrl+C stops it.
If this isolated Salapang demo already uses port 3000, the launcher reuses it and
prints its URL. If another app or a hosted-connected server uses the port, stop
that server first. Startup does not terminate unrelated processes. Use
`start.bat migrate` separately if you need to migrate while the demo is running.

## Setup

Install Node.js/npm and PostgreSQL with its `psql` and `pg_dump` client tools.
Start the PostgreSQL service and create an empty local database, then add your
own credentials to the ignored `.env.local`:

```env
LOCAL_DATABASE_URL=postgresql://postgres:YOUR_LOCAL_PASSWORD@127.0.0.1:5432/tailoring_db
```

The runner finds PostgreSQL client tools on PATH or under the standard Windows
PostgreSQL installation directory. `PSQL_PATH` can override its executable path.
Only loopback connections and loopback PostgreSQL server addresses are accepted.
The hosted Supabase URL is never used for migrations.

## Two separate testing environments

The website runs in the existing **browser demo mode**, without sign-in. It uses
browser storage for orders, drafts and customization. The launcher clears hosted
Supabase/AI credentials in its child process and disables simulated payments;
`.env.local` and production configuration remain unchanged. AI services and
hosted administration are unavailable in this isolated launch.

The migrated **local PostgreSQL database is for SQL tests**. Compatibility tables
and claim helpers supply the Supabase objects referenced by the SQL migrations.
They do not provide an Auth service, JWT verification, file uploads, PostgREST or
Storage HTTP API. The demo website does not read/write this PostgreSQL database.
Use the same browser/URL origin to retain browser demo data between sessions.
For a database-backed Supabase website, use a full local Supabase stack instead.

Production SQL and RLS/MFA rules are preserved. The compatibility SQL is outside
the production migrations directory, requires an explicit local-test flag and
refuses to replace existing Auth/Storage tables. Test roles have no login.

## Migration and verification commands

```powershell
.\start.bat migrate       # Migrations only; no server
.\start.bat check         # Read-only migration status
npm run db:local:migrate
npm run db:local:status
npm run db:local:verify    # SQL permission smoke test; fixture changes roll back
```

The runner backs up the target with `pg_dump` before applying changes. Backups
and logs live under the ignored `artifacts/local-db/` directory. It installs the
local compatibility layer, `schema.sql`, and every numbered migration in order.
All pending steps and their ledger entries apply in one transaction; a failure
in that SQL batch rolls it back. Post-install verification stops startup if the
expected tables/RPCs/policies are missing. Production SQL files are not edited.

`local_dev.schema_migrations` records filenames and SHA-256 hashes with line-ending
normalization (so Git's Windows CRLF conversion is harmless). Repeat launches
skip applied steps. Editing an applied migration causes a failure: add a new
migration instead. Existing application tables without this local ledger are
refused rather than overwritten or reset. No sample customer/order records are
seeded automatically.

The smoke test checks draft save/reopen, cross-account isolation and rejection of
approval without MFA on actual local PostgreSQL. Its identities and draft rows
are rolled back. This verifies SQL behavior; it does not simulate a working
Supabase authentication or storage server.

## Verified installation

On this workspace, `tailoring_db` received the compatibility layer, base schema
and all eight numbered migrations. The repeat run skipped them, and the SQL
permission smoke test passed with fixtures rolled back. `start.bat check` and
`start.bat migrate` both passed. The default launcher started the actual website;
browser verification confirmed no sign-in redirect, a real garment preview,
draft save/reopen in browser storage, and HTTP 401 for private database API access.
The full unit/security suite passed 43 tests. Evidence and the pre-migration
backup are under `artifacts/local-db/`.
# Optional Cloudflare generation

Set `LOCAL_ENABLE_CLOUDFLARE_AI=true` in `.env.local` along with the existing
`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` and model. Stop the running launcher
and run `start.bat` again. This enables real, potentially billable Cloudflare
generation only on the launcher bound to `127.0.0.1`; hosted Supabase, payment
credentials and other AI providers remain isolated. Default is false. Changing
the flag requires a restart; reopening the batch file reuses an existing server.
