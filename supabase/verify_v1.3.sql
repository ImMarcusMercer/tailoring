-- Salapang Tailors v1.3 verification queries.
-- Run after setup_v1.3.sql or after the v1.3 migration.

-- 1) RLS must be enabled on all application tables.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in (
    'profiles','customers','measurement_profiles','designs','design_reviews','suppliers',
    'inventory_items','orders','order_items','order_status_history','inventory_transactions',
    'fittings','payments','audit_logs','app_settings'
  )
order by c.relname;

-- 2) All application storage buckets should remain private.
select id, public, file_size_limit, allowed_mime_types
from storage.buckets
where id in ('design-assets','custom-artwork','garment-models')
order by id;

-- 3) Customer custom-design creation must be disabled in v1.3.
select id, demo_payments_enabled, customer_custom_designs_enabled
from public.app_settings
where id = 'default';

-- 4) Confirm the custom-design trigger exists.
select tgname, pg_get_triggerdef(oid) as definition
from pg_trigger
where tgrelid = 'public.order_items'::regclass
  and not tgisinternal
  and tgname = 'enforce_custom_design_access_trigger';

-- 5) Inspect the relevant storage policies. Customer insert should reference
-- customer_custom_designs_enabled; administrator custom-artwork upload must require AAL2.
select policyname, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname in (
    'v1.3 admin custom artwork insert',
    'v1.3 admin custom artwork update',
    'v1.3 admin custom artwork delete',
    'v1.3 customer custom artwork insert'
  )
order by policyname;

-- 6) Confirm direct operational writes remain revoked from authenticated clients.
select table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'authenticated'
  and table_schema = 'public'
  and table_name in ('designs','orders','order_items','inventory_items','payments')
order by table_name, privilege_type;

-- 7) Checkout must retain individual details and reject omitted details.
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'order_items' and column_name = 'jersey_details';

select position(
  $check$jsonb_typeof(command->'jersey_details') is distinct from 'array'$check$
  in pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure)
) > 0 as jersey_details_required;

-- Design Studio additive installation
select to_regclass('public.studio_drafts') is not null as studio_drafts_installed,
 to_regclass('public.studio_assets') is not null as studio_assets_installed,
 to_regprocedure('public.studio_save(uuid,integer,jsonb,uuid,text,text)') is not null as studio_save_installed;
