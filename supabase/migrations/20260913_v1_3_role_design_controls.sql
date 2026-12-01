-- Salapang Tailors v1.3
-- Tightens custom-design permissions while preserving the feature behind a disabled setting.
-- Safe upgrade path for an existing v1.2 database.

begin;

alter table public.order_items
  add column if not exists jersey_details jsonb;

alter table public.app_settings
  add column if not exists customer_custom_designs_enabled boolean not null default false;

-- v1.3 intentionally keeps customer custom-design creation disabled.
update public.app_settings
set customer_custom_designs_enabled = false
where id = 'default';

-- Defense in depth: even if a client crafts an order.create payload manually,
-- a customer/staff account cannot insert custom_design order items while the feature is disabled.
create or replace function private.enforce_custom_design_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role public.user_role;
  feature_enabled boolean := false;
  actor_aal text := coalesce(auth.jwt()->>'aal', 'aal1');
begin
  if new.custom_design is null then
    return new;
  end if;

  select p.role into actor_role
  from public.profiles p
  where p.id = auth.uid();

  if actor_role in ('owner','admin') then
    if actor_aal <> 'aal2' then
      raise exception 'Two-factor verification is required before creating a custom design.';
    end if;
    return new;
  end if;

  select coalesce(s.customer_custom_designs_enabled, false)
  into feature_enabled
  from public.app_settings s
  where s.id = 'default';

  if actor_role = 'customer' and feature_enabled then
    return new;
  end if;

  raise exception 'Custom design requests are currently available through shop administrators only.';
end;
$$;

revoke all on function private.enforce_custom_design_access() from public, anon, authenticated;

drop trigger if exists enforce_custom_design_access_trigger on public.order_items;
create trigger enforce_custom_design_access_trigger
before insert or update of custom_design on public.order_items
for each row
execute function private.enforce_custom_design_access();

-- Replace the permissive v1.2 customer upload rule. Existing customer artwork remains readable
-- to its owner so historical custom orders continue to render.
drop policy if exists "v1.2 customer artwork insert" on storage.objects;
drop policy if exists "v1.3 admin custom artwork insert" on storage.objects;
drop policy if exists "v1.3 admin custom artwork update" on storage.objects;
drop policy if exists "v1.3 admin custom artwork delete" on storage.objects;
drop policy if exists "v1.3 customer custom artwork insert" on storage.objects;

create policy "v1.3 admin custom artwork insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "v1.3 admin custom artwork update"
on storage.objects for update to authenticated
using (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
)
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
);

create policy "v1.3 admin custom artwork delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
);

-- Capability is retained for a future release but disabled by app_settings in v1.3.
create policy "v1.3 customer custom artwork insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) = 'customer'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and coalesce((
    select s.customer_custom_designs_enabled
    from public.app_settings s
    where s.id = 'default'
  ), false)
);

commit;
