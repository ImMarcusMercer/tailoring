-- Tailoring Shop v1.2 post-install verification (read-only queries).
-- Run in Supabase SQL Editor after setup_v1.2.sql / the v1.2 migration.

-- 1) Core tables should all have RLS enabled.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
  and c.relname in (
    'profiles','customers','measurement_profiles','designs','design_reviews',
    'suppliers','inventory_items','orders','order_items','order_status_history',
    'inventory_transactions','fittings','payments','audit_logs','app_settings'
  )
order by c.relname;

-- 2) All application buckets must be private and have the expected limits.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('design-assets','custom-artwork','garment-models')
order by id;

-- 3) Connected payment simulation should be false unless intentionally enabled for a demo.
select id, demo_payments_enabled from public.app_settings where id='default';

-- 4) Confirm the transactional mutation RPC and private role helper exist.
select to_regprocedure('public.atelier_mutate(jsonb)') as mutation_rpc,
       to_regprocedure('private.current_role()') as private_role_helper;

-- 5) Inspect policies installed on the sensitive tables/buckets.
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname='public' and tablename in ('profiles','customers','orders','payments','audit_logs'))
   or (schemaname='storage' and tablename='objects')
order by schemaname, tablename, policyname;
