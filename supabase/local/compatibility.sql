-- Standalone PostgreSQL SQL-test support ONLY. Not a Supabase Auth/Storage server.
-- The local runner sets this transaction-local flag after verifying loopback.
do $$ begin
  if current_setting('salapang.local_test_mode', true) is distinct from 'on'
     or coalesce(host(inet_server_addr()), '') not in ('127.0.0.1', '::1') then
    raise exception 'Local compatibility requires the loopback-only local database runner.';
  end if;
  if to_regclass('auth.users') is not null or to_regclass('storage.objects') is not null then
    raise exception 'Refusing to replace existing Auth/Storage objects.';
  end if;
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema auth;
create schema storage;
create table auth.users (
  id uuid primary key default gen_random_uuid(), email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)
$$;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),auth.jwt()->>'sub')::uuid
$$;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner uuid references auth.users(id), metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(), unique(bucket_id,name)
);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$
  select (string_to_array(name,'/'))[1:greatest(array_length(string_to_array(name,'/'),1)-1,0)]
$$;
grant usage on schema public,auth,storage to anon,authenticated,service_role;
grant all on storage.objects,storage.buckets to service_role;
grant select,insert,update,delete on storage.objects to authenticated;
alter default privileges in schema public grant all on tables to authenticated;
alter default privileges in schema public grant usage,select on sequences to authenticated;

create table local_dev.environment (
  id boolean primary key default true check(id),
  description text not null,
  created_at timestamptz not null default now()
);
insert into local_dev.environment(description) values
  ('Standalone local PostgreSQL SQL-test compatibility. No login service, token verification or object-storage API.');
