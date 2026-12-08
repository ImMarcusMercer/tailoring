-- Guest reads are limited to published catalog fields and published render assets.
-- Designer is registered with customer-level access pending role-boundary approval.
begin;
alter type public.user_role add value if not exists 'designer';

create or replace function private.current_role() returns public.user_role
language sql stable security definer set search_path='' as $$
 select coalesce((select case when p.role::text='designer' then 'customer'::public.user_role else p.role end
 from public.profiles p where p.id=(select auth.uid())),'customer'::public.user_role);
$$;
revoke all on function private.current_role() from public,anon,authenticated;
grant execute on function private.current_role() to authenticated;

-- The transactional mutation RPC reads profiles directly. Normalize the pending
-- role there too, preserving all existing ownership/payment/MFA/history rules.
do $migration$
declare original text; updated text;
begin
 select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure) into original;
 updated:=replace(original,
 $old$select role into actor_role from public.profiles where id=actor;$old$,
 $new$select case when role::text='designer' then 'customer'::public.user_role else role end into actor_role from public.profiles where id=actor;$new$);
 if updated=original and position($check$when role::text='designer' then 'customer'$check$ in original)=0 then
  raise exception 'Unrecognized mutation RPC; apply the existing business migrations first';
 end if;
 if updated<>original then execute updated; end if;
end $migration$;

create or replace function public.catalog_asset_visible(bucket text, object_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select bucket in ('design-assets','custom-artwork','garment-models','studio-private')
 and object_path is not null and object_path<>'' and position('..' in object_path)=0
 and (
  exists(select 1 from public.designs d where d.is_published and (
   (bucket in ('design-assets','custom-artwork') and (
    d.front_asset_path='asset://'||bucket||'/'||object_path or d.back_asset_path='asset://'||bucket||'/'||object_path
    or (bucket='design-assets' and (d.front_asset_path=object_path or d.back_asset_path=object_path))))
   or (bucket='garment-models' and (d.model_asset_path='asset://garment-models/'||object_path or d.model_asset_path=object_path))
  ))
  or (bucket='studio-private' and exists(
   select 1 from public.studio_assets a join public.designs d on d.is_published
   where a.path=object_path and a.kind='atlas' and (
    d.front_asset_path='/api/studio/assets/'||a.id::text or d.back_asset_path='/api/studio/assets/'||a.id::text
    or d.studio_snapshot->>'atlasUrl'='/api/studio/assets/'||a.id::text
    or exists(select 1 from jsonb_each_text(case when jsonb_typeof(d.studio_snapshot->'variantAtlases')='object' then d.studio_snapshot->'variantAtlases' else '{}'::jsonb end) v
      where v.value='/api/studio/assets/'||a.id::text)
   )
  ))
 );
$$;
revoke all on function public.catalog_asset_visible(text,text) from public;
grant execute on function public.catalog_asset_visible(text,text) to anon,authenticated;

create or replace function public.guest_studio_asset(asset uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('path',a.path) from public.studio_assets a
 where a.id=asset and a.kind='atlas' and public.catalog_asset_visible('studio-private',a.path);
$$;
revoke all on function public.guest_studio_asset(uuid) from public;
grant execute on function public.guest_studio_asset(uuid) to anon,authenticated;

-- No public table SELECT grants. The RPC intentionally omits account/owner IDs,
-- private drafts, request IDs, originals, source documents and reviewer identity.
create or replace function public.guest_catalog() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'designs',coalesce((select jsonb_agg(jsonb_build_object(
   'id',d.id,'name',d.name,'category',d.category,'description',d.description,
   'base_price',d.base_price,'fabric',d.fabric,'available_sizes',d.available_sizes,
   'front_asset_path',d.front_asset_path,'back_asset_path',d.back_asset_path,'model_asset_path',d.model_asset_path,
   'is_published',true,'studio_snapshot',case when d.studio_snapshot is null then null else
     jsonb_strip_nulls(jsonb_build_object('draftId','','revision',d.studio_snapshot->'revision',
      'templateVersion',d.studio_snapshot->>'templateVersion','category',d.studio_snapshot->>'category',
      'dressStyle',d.studio_snapshot->>'dressStyle','atlasUrl',d.studio_snapshot->>'atlasUrl',
      'variantAtlases',d.studio_snapshot->'variantAtlases')) end
 ) order by d.name) from public.designs d where d.is_published),'[]'::jsonb),
 'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'design_id',r.design_id,'rating',r.rating,'comment',r.comment))
 from public.design_reviews r join public.designs d on d.id=r.design_id where r.is_visible and d.is_published),'[]'::jsonb)
 );
$$;
revoke all on function public.guest_catalog() from public;
grant execute on function public.guest_catalog() to anon,authenticated;

grant usage on schema storage to anon;
alter table storage.objects enable row level security;
grant select on storage.objects to anon;
drop policy if exists guest_published_catalog_assets on storage.objects;
create policy guest_published_catalog_assets on storage.objects for select to anon
 using(public.catalog_asset_visible(bucket_id,name));
-- Existing authenticated policies, mutation grants, MFA and private buckets stay intact.
commit;
