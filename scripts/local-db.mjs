import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const sqlString = value => "'" + value.replaceAll("'", "''") + "'";

export function parseLocalDatabaseUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Set a valid LOCAL_DATABASE_URL in .env.local.'); }
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['localhost', '127.0.0.1', '::1'].includes(host))
    throw new Error('LOCAL_DATABASE_URL must target localhost, 127.0.0.1 or ::1. Remote databases are refused.');
  const database = decodeURIComponent(url.pathname.slice(1));
  if (!database || ['DATABASE_NAME', 'YOUR_ACTUAL_DATABASE_NAME'].includes(database) || !url.username)
    throw new Error('Replace the local database/user placeholders in LOCAL_DATABASE_URL.');
  if ([...url.searchParams.keys()].some(key => key !== 'sslmode'))
    throw new Error('Only sslmode is supported as a local connection URL option.');
  const user=decodeURIComponent(url.username), password=decodeURIComponent(url.password);
  if ([database,user,password].some(part => /[\0\r\n]/.test(part)))
    throw new Error('Local connection values must not contain control characters.');
  return { host: host === 'localhost' ? '127.0.0.1' : host, port: url.port || '5432', database,
    user, password, sslmode: url.searchParams.get('sslmode') || 'prefer' };
}

export function transactionBody(sql) {
  // These repository migrations have standalone outer BEGIN/COMMIT lines.
  // PL/pgSQL BEGIN blocks have no semicolon and are preserved.
  return sql.replace(/^\s*(?:begin|commit)\s*;[ \t]*\r?$/gim, '');
}

export function migrationHashes(sql) {
  const normalized=sql.replace(/\r\n/g,'\n');
  const digest=value=>createHash('sha256').update(value).digest('hex');
  return {sha256:digest(normalized),compatible:[digest(sql),digest(normalized),digest(normalized.replace(/\n/g,'\r\n'))]};
}

function binary(name) {
  if (name === 'psql' && process.env.PSQL_PATH && existsSync(process.env.PSQL_PATH)) return process.env.PSQL_PATH;
  const found = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [name], { encoding: 'utf8', windowsHide: true });
  const first = found.stdout?.trim().split(/\r?\n/)[0];
  if (found.status === 0 && first) return first;
  const base = path.join(process.env.ProgramFiles || 'C:/Program Files', 'PostgreSQL');
  if (existsSync(base)) for (const version of readdirSync(base).sort((a,b) => b.localeCompare(a,undefined,{numeric:true}))) {
    const candidate = path.join(base,version,'bin',name+'.exe'); if (existsSync(candidate)) return candidate;
  }
  throw new Error(`Install PostgreSQL client tools (${name}) or add them to PATH.`);
}

export function openLocalDatabase() {
  const { loadEnvConfig } = require('@next/env');
  loadEnvConfig(root, true, { info() {}, error() {} });
  const config = parseLocalDatabaseUrl(process.env.LOCAL_DATABASE_URL || '');
  const env = { ...process.env, PGHOST:config.host, PGHOSTADDR:config.host, PGPORT:config.port, PGDATABASE:config.database,
    PGUSER:config.user, PGPASSWORD:config.password, PGSSLMODE:config.sslmode, PGCONNECT_TIMEOUT:'5', PGAPPNAME:'salapang-local-migrations' };
  delete env.PGOPTIONS; delete env.PGSERVICE;
  const psql = binary('psql');
  const clean = value => config.password ? value.replaceAll(config.password, '[REDACTED]') : value;
  function execute(sql, json = false) {
    const result = spawnSync(psql, ['-X','-w','-q','-v','ON_ERROR_STOP=1', ...(json ? ['-A','-t'] : [])],
      { input:sql, encoding:'utf8', env, windowsHide:true, maxBuffer:16*1024*1024 });
    if (result.error || result.status !== 0) throw new Error(clean(result.stderr || result.error?.message || 'Local database command failed.'));
    return result.stdout.trim();
  }
  const query = sql => JSON.parse(execute(`select coalesce(json_agg(result),'[]'::json) from (${sql}) result;`,true));
  const info = query("select current_database() as database,host(inet_server_addr()) as address,to_regclass('public.profiles') is not null as installed,to_regclass('auth.users') is not null as auth,to_regclass('storage.objects') is not null as storage,to_regclass('local_dev.schema_migrations') is not null as history")[0];
  if (!['127.0.0.1','::1'].includes(info.address)) throw new Error('The PostgreSQL server address is not loopback. Refusing migration.');
  return { config, env, psql, execute, query, info, clean };
}

const connection=openLocalDatabase;

function plan(db) {
  const applied = db.info.history ? db.query('select id,sha256 from local_dev.schema_migrations') : [];
  if (!db.info.history && db.info.installed) throw new Error('Existing application tables have no local migration ledger. Refusing to replay the baseline over them.');
  if (db.info.auth !== db.info.storage) throw new Error('Partial Auth/Storage schemas found; refusing to replace them.');
  const paths = [
    ...(!db.info.auth ? ['supabase/local/compatibility.sql'] : []),
    'supabase/schema.sql',
    ...readdirSync(path.join(root,'supabase/migrations')).filter(name => /^\d{8}_[a-z0-9_]+\.sql$/i.test(name)).sort().map(name => 'supabase/migrations/'+name),
  ];
  // Keep the compatibility checksum checked on subsequent runs too.
  if (applied.some(row => row.id === 'supabase/local/compatibility.sql') && !paths.includes('supabase/local/compatibility.sql')) paths.unshift('supabase/local/compatibility.sql');
  return paths.map(id => {
    const sql = readFileSync(path.join(root,id),'utf8'), hashes=migrationHashes(sql), previous = applied.find(row => row.id === id);
    if (previous && !hashes.compatible.includes(previous.sha256)) throw new Error(`Previously applied migration changed: ${id}. Add a new migration instead.`);
    return { id, sql, sha256:hashes.sha256, pending:!previous };
  });
}

function verify(db) {
  const required = ['profiles','customers','designs','orders','order_items','custom_design_requests','studio_drafts','studio_assets','studio_revisions'];
  const tables = db.query(`select c.relname as name,c.relrowsecurity as rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in (${required.map(sqlString).join(',')})`);
  if (tables.length !== required.length || tables.some(row => !row.rls)) throw new Error('Local verification failed: application tables or RLS are missing.');
  const functions = db.query("select to_regprocedure('public.studio_save(uuid,integer,jsonb,uuid,text,text)') is not null as save,to_regprocedure('public.studio_publish(uuid,integer,numeric,text,text)') is not null as publish,to_regprocedure('public.atelier_mutate(jsonb)') is not null as business")[0];
  if (!Object.values(functions).every(Boolean)) throw new Error('Local verification failed: application RPCs are missing.');
  const buckets = db.query("select id,public from storage.buckets where id in ('design-assets','custom-artwork','garment-models','studio-private')");
  if (buckets.length !== 4 || buckets.some(row => row.public)) throw new Error('Local verification failed: private storage bucket metadata is missing.');
  return { tables, functions, privateBuckets:buckets.map(row => row.id) };
}

export function migrateLocalDatabase({ statusOnly = false } = {}) {
  const db = connection(), steps = plan(db), pending = steps.filter(step => step.pending);
  console.log(`Local PostgreSQL: ${db.config.host}:${db.config.port}/${db.config.database}`);
  if (statusOnly) { console.log(JSON.stringify({ applied:steps.length-pending.length,pending:pending.map(step => step.id), ...(db.info.installed ? {verification:verify(db)} : {}) },null,2)); return; }
  let backup;
  if (pending.length) {
    const directory = path.join(root,'artifacts/local-db/backups'); mkdirSync(directory,{recursive:true});
    backup = path.join(directory,db.config.database.replace(/[^a-z0-9_-]/gi,'_')+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.dump');
    const dump = spawnSync(path.join(path.dirname(db.psql),process.platform==='win32'?'pg_dump.exe':'pg_dump'),['-w','-Fc','-f',backup],{env:db.env,encoding:'utf8',windowsHide:true});
    if (dump.error || dump.status !== 0) throw new Error(db.clean(dump.stderr || dump.error?.message || 'Backup failed; migration stopped.'));
    let sql = "begin;\nselect pg_advisory_xact_lock(hashtext('salapang-local-migrations'));\nset local salapang.local_test_mode='on';\ncreate schema if not exists local_dev;\nrevoke all on schema local_dev from public;\ncreate table if not exists local_dev.schema_migrations(id text primary key,sha256 text not null,applied_at timestamptz not null default now());\n";
    for (const step of pending) sql += transactionBody(step.sql)+`\ninsert into local_dev.schema_migrations(id,sha256) values(${sqlString(step.id)},${sqlString(step.sha256)});\n`;
    db.execute(sql+'\ncommit;');
    for (const step of pending) console.log('Applied '+step.id);
    console.log('Backup saved under artifacts/local-db/backups/.');
  } else console.log('Local database is up to date; no migrations replayed.');
  const verification = verify(db), report = { database:db.config.database,address:db.config.host,applied:pending.map(step=>step.id),totalTracked:steps.length,backup:backup ? path.relative(root,backup) : null,verification };
  mkdirSync(path.join(root,'artifacts/local-db'),{recursive:true});
  writeFileSync(path.join(root,'artifacts/local-db/last-migration.json'),JSON.stringify(report,null,2)+'\n');
  console.log(`Verified ${verification.tables.length} application tables with RLS, business/studio RPCs and ${verification.privateBuckets.length} private buckets.`);
}

export function verifyLocalDatabase() {
  const db=connection();
  if (plan(db).some(step=>step.pending)) throw new Error('Apply pending local migrations before verification.');
  verify(db);
  db.execute(readFileSync(path.join(root,'supabase/local/verify.sql'),'utf8'));
  console.log('Local SQL smoke test passed: draft save/reopen, cross-account RLS and MFA rejection. Fixture changes rolled back.');
}

export async function checkLocalPort(port = 3000) {
  await new Promise((resolve,reject) => { const server=net.createServer();server.once('error',()=>reject(new Error(`Port ${port} is already in use. Stop the previous local server, then run start.bat again.`)));server.listen(port,'127.0.0.1',()=>server.close(resolve)); });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const command = process.argv[2] || 'migrate';
    if (command === 'check-port') await checkLocalPort();
    else if (command === 'migrate' || command === 'status') migrateLocalDatabase({statusOnly:command==='status'});
    else if (command === 'verify') verifyLocalDatabase();
    else throw new Error('Usage: node scripts/local-db.mjs migrate|status|verify|check-port');
  } catch (error) { console.error(error.message); process.exitCode=1; }
}
