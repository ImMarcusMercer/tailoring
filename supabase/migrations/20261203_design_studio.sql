-- Additive studio storage. Existing mutation functions and historical rows are untouched.
begin;
create table if not exists public.studio_drafts (
 id uuid primary key, owner_id uuid not null references public.profiles(id), name text not null,
 document jsonb not null, revision integer not null default 1,
 status text not null default 'draft' check(status in ('draft','submitted','approved','rejected','published')),
 atlas_id uuid, review_note text not null default '', published_design_id uuid references public.designs(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.studio_assets (
 id uuid primary key, owner_id uuid not null references public.profiles(id), path text unique not null,
 kind text not null check(kind in ('source','atlas')), mime text not null, bytes integer not null check(bytes between 1 and 8388608),
 width integer not null check(width between 1 and 4096), height integer not null check(height between 1 and 4096),
 created_at timestamptz not null default now()
);
alter table public.studio_drafts add column if not exists request_id uuid references public.custom_design_requests(id);
alter table public.studio_drafts add column if not exists variant_atlases jsonb not null default '{}'::jsonb;
create table if not exists public.studio_revisions (
 draft_id uuid not null references public.studio_drafts(id), revision integer not null,
 document jsonb not null, atlas_id uuid, actor_id uuid not null references public.profiles(id), created_at timestamptz not null default now(), primary key(draft_id,revision)
);
alter table public.designs add column if not exists studio_snapshot jsonb;
alter table public.order_items add column if not exists studio_snapshot jsonb;
alter table public.studio_drafts enable row level security;
alter table public.studio_assets enable row level security;
alter table public.studio_revisions enable row level security;
revoke all on public.studio_drafts,public.studio_assets,public.studio_revisions from anon,authenticated;
grant select on public.studio_drafts,public.studio_assets,public.studio_revisions to authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant select,insert on public.studio_assets to service_role;
 end if;
end $$;
-- Only the authenticated, raster-validating server endpoint may write assets.
-- Never grant direct client metadata writes that bypass signature validation.
create index if not exists studio_drafts_owner on public.studio_drafts(owner_id,updated_at desc);
create index if not exists studio_assets_owner on public.studio_assets(owner_id,created_at desc);
drop policy if exists studio_draft_read on public.studio_drafts;
create policy studio_draft_read on public.studio_drafts for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff'));
drop policy if exists studio_asset_read on public.studio_assets;
create policy studio_asset_read on public.studio_assets for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff') or (kind='atlas' and exists(select 1 from public.studio_drafts d join public.designs p on p.id=d.published_design_id where d.atlas_id=studio_assets.id and p.is_published)));
create or replace function private.can_read_studio_atlas(asset uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.designs p where p.is_published and (p.studio_snapshot->>'atlasUrl'='/api/studio/assets/'||asset::text or exists(select 1 from jsonb_each_text(coalesce(p.studio_snapshot->'variantAtlases','{}'::jsonb)) v where v.value='/api/studio/assets/'||asset::text)))
 or exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id join public.customers c on c.id=o.customer_id where c.auth_user_id=auth.uid() and (i.studio_snapshot->>'atlasUrl'='/api/studio/assets/'||asset::text or exists(select 1 from jsonb_each_text(coalesce(i.studio_snapshot->'variantAtlases','{}'::jsonb)) v where v.value='/api/studio/assets/'||asset::text)))
$$;
revoke all on function private.can_read_studio_atlas(uuid) from public,anon;
grant execute on function private.can_read_studio_atlas(uuid) to authenticated;
create or replace function private.can_read_draft_source(asset uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.studio_drafts d cross join lateral jsonb_array_elements(d.document->'sources') s where d.owner_id=auth.uid() and (s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text))
$$;
revoke all on function private.can_read_draft_source(uuid) from public,anon;
grant execute on function private.can_read_draft_source(uuid) to authenticated;
drop policy studio_asset_read on public.studio_assets;
create policy studio_asset_read on public.studio_assets for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff') or private.can_read_draft_source(id) or (kind='atlas' and private.can_read_studio_atlas(id)));
drop policy if exists studio_asset_insert on public.studio_assets;
create policy studio_asset_insert on public.studio_assets for insert to authenticated with check(false);
drop policy if exists studio_revision_read on public.studio_revisions;
create policy studio_revision_read on public.studio_revisions for select to authenticated using(exists(select 1 from public.studio_drafts d where d.id=draft_id and (d.owner_id=auth.uid() or private.current_role() in ('owner','admin','staff'))));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('studio-private','studio-private',false,8388608,array['image/png']) on conflict(id) do nothing;
drop policy if exists studio_storage_insert on storage.objects;
create policy studio_storage_insert on storage.objects for insert to authenticated with check(false);
drop policy if exists studio_storage_read on storage.objects;
create policy studio_storage_read on storage.objects for select to authenticated using(bucket_id='studio-private' and exists(select 1 from public.studio_assets a where a.path=name));

create or replace function public.studio_save(draft uuid, expected_revision integer, editor jsonb, atlas uuid, next_status text default 'draft', note text default '') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare current_row public.studio_drafts; actor uuid:=auth.uid(); role_name text:=private.current_role(); privileged boolean; source jsonb; ref text; asset_uuid uuid; result public.studio_drafts; panel text; required_panels text[];
begin
 if actor is null then raise exception 'Sign in required'; end if;
 privileged:=coalesce(role_name in ('admin','owner') and auth.jwt()->>'aal'='aal2',false);
 select * into current_row from public.studio_drafts where id=draft for update;
 if found and current_row.owner_id<>actor and not privileged then raise exception 'Draft access denied'; end if;
 if current_row.id is not null and current_row.revision<>expected_revision then raise exception 'Revision conflict; reload before saving'; end if;
 if current_row.id is null and expected_revision<>0 then raise exception 'Revision conflict'; end if;
 if current_row.status='published' then raise exception 'Published designs are immutable; duplicate as a new draft'; end if;
 if next_status not in ('draft','submitted','approved','rejected') then raise exception 'Invalid status'; end if;
 if next_status in ('approved','rejected') and not privileged then raise exception 'Admin MFA required'; end if;
 if next_status in ('approved','rejected') and coalesce(current_row.status,'draft') not in ('submitted','approved','rejected') then raise exception 'Submit before review'; end if;
 if editor->>'requestId' is not null and not exists(select 1 from public.custom_design_requests r where r.id=(editor->>'requestId')::uuid and (r.requester_id=actor or privileged or role_name='staff')) then raise exception 'Request ownership denied'; end if;
 if not privileged and current_row.status in ('submitted','approved') then raise exception 'Withdraw to a new draft before editing submitted work'; end if;
 if octet_length(editor::text)>1048576 or coalesce(editor->>'version','')<>'1' or coalesce(editor->>'templateVersion','')<>'retail-panels-v2-uv1' or coalesce(editor->>'mode','') not in ('A','B','C') or coalesce(editor->>'category','') not in ('Dress Shirt','Polo','T-Shirt','Jersey','Blazer','Pants','Dress') or coalesce(editor->>'size','') not in ('XS','S','M','L','XL','XXL') or coalesce(editor->>'sex','') not in ('male','female') or coalesce(jsonb_typeof(editor->'sources'),'')<>'array' or coalesce(jsonb_typeof(editor->'layers'),'')<>'array' or jsonb_array_length(editor->'sources')>24 or jsonb_array_length(editor->'layers')>80 then raise exception 'Invalid editor document'; end if;
 for source in select value from jsonb_array_elements(editor->'sources') loop
  foreach ref in array array[source->>'url',source->>'originalUrl'] loop
   if ref is null or ref !~ '^/api/studio/assets/[0-9a-f-]{36}$' then raise exception 'Unsafe source reference'; end if;
   asset_uuid:=split_part(ref,'/',5)::uuid;
   if not exists(select 1 from public.studio_assets a where a.id=asset_uuid and (a.owner_id=actor or (privileged and a.owner_id=current_row.owner_id))) then raise exception 'Source ownership denied'; end if;
  end loop;
 end loop;
 if not exists(select 1 from public.studio_assets a where a.id=atlas and a.kind='atlas' and a.owner_id=actor) then raise exception 'Atlas ownership denied'; end if;
 if editor->>'mode'='A' and next_status in ('submitted','approved') and coalesce(editor->>'atlasConfirmed','false')<>'true' then raise exception 'Confirm UV template and coverage'; end if;
 if editor->>'mode'='B' and next_status in ('submitted','approved') then
  required_panels:=case editor->>'category' when 'Pants' then array['front','back','waistband'] when 'Dress' then array['front','back','collar'] when 'Dress Shirt' then array['front','back','leftSleeve','rightSleeve','collar','leftCuff','rightCuff'] else array['front','back','leftSleeve','rightSleeve','collar'] end;
  foreach panel in array required_panels loop
   if not coalesce(editor->'confirmedBlankPanels','[]'::jsonb) ? panel and not exists(select 1 from jsonb_array_elements(editor->'layers') l where l->>'panel'=panel and l->>'visible'='true') then raise exception 'Confirm missing panel: %',panel; end if;
  end loop;
 end if;
 insert into public.studio_drafts(id,owner_id,name,document,revision,status,atlas_id,review_note) values(draft,coalesce(current_row.owner_id,actor),left(editor->>'name',120),editor,coalesce(current_row.revision,0)+1,next_status,atlas,left(note,2000)) on conflict(id) do update set name=excluded.name,document=excluded.document,revision=excluded.revision,status=excluded.status,atlas_id=excluded.atlas_id,review_note=excluded.review_note,updated_at=now() returning * into result;
 update public.studio_drafts set variant_atlases='{}'::jsonb where id=draft;
 insert into public.studio_revisions(draft_id,revision,document,atlas_id,actor_id) values(draft,result.revision,editor,atlas,actor);
 if editor->>'requestId' is not null then
  update public.studio_drafts set request_id=(editor->>'requestId')::uuid where id=draft;
  if next_status<>'draft' then update public.custom_design_requests set status=case next_status when 'submitted' then 'artwork_review' when 'approved' then 'artwork_approved' else 'rejected' end where id=(editor->>'requestId')::uuid; end if;
 end if;
 return to_jsonb(result);
end $$;
revoke all on function public.studio_save(uuid,integer,jsonb,uuid,text,text) from public,anon;
grant execute on function public.studio_save(uuid,integer,jsonb,uuid,text,text) to authenticated;

create or replace function public.studio_variant_atlases(draft uuid,expected_revision integer,outputs jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.studio_drafts; fit text; size_name text; ref text;
begin
 if auth.uid() is null or coalesce(private.current_role(),'') not in ('owner','admin') or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Admin MFA required'; end if;
 select * into d from public.studio_drafts where id=draft for update;
 if d.id is null or d.status<>'approved' or d.revision<>expected_revision then raise exception 'Approve current revision first'; end if;
 if jsonb_typeof(outputs)<>'object' or (select count(*) from jsonb_object_keys(outputs))<>12 then raise exception 'All 12 fitted atlas outputs are required'; end if;
 foreach fit in array array['male','female'] loop foreach size_name in array array['XS','S','M','L','XL','XXL'] loop
  ref:=outputs->>(fit||'_'||size_name);
  if ref is null or ref !~ '^/api/studio/assets/[0-9a-f-]{36}$' then raise exception 'Invalid fitted atlas reference'; end if;
  if not exists(select 1 from public.studio_assets a where a.id=split_part(ref,'/',5)::uuid and a.kind='atlas' and a.owner_id=auth.uid()) then raise exception 'Fitted atlas ownership denied'; end if;
 end loop;end loop;
 update public.studio_drafts set variant_atlases=outputs where id=draft;
end $$;
revoke all on function public.studio_variant_atlases(uuid,integer,jsonb) from public,anon;
grant execute on function public.studio_variant_atlases(uuid,integer,jsonb) to authenticated;

create or replace function public.studio_publish(draft uuid, expected_revision integer, price numeric, fabric_name text, description_text text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.studio_drafts; design uuid; snapshot jsonb;
begin
 if auth.uid() is null or coalesce(private.current_role(),'') not in ('owner','admin') or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Admin MFA required'; end if;
 select * into d from public.studio_drafts where id=draft for update;
 if d.id is null or d.status<>'approved' or d.revision<>expected_revision then raise exception 'Approve the current revision before publishing'; end if;
 if (select count(*) from jsonb_object_keys(d.variant_atlases))<>12 then raise exception 'Generate all fitted atlas outputs before publishing'; end if;
 if price<=0 or price>10000000 or length(fabric_name)<2 or length(description_text)<10 then raise exception 'Enter existing shop price, fabric and description'; end if;
 -- Public catalog/order snapshots expose only the baked atlas and pinned fit.
 -- Originals and editable source documents stay in private draft revisions.
 snapshot:=jsonb_build_object('draftId',d.id,'revision',d.revision,'templateVersion',d.document->>'templateVersion','atlasUrl','/api/studio/assets/'||d.atlas_id::text,'variantAtlases',d.variant_atlases,'category',d.document->>'category');
 insert into public.designs(name,category,description,base_price,fabric,front_asset_path,back_asset_path,is_published,created_by,studio_snapshot) values(d.name,d.document->>'category',description_text,price,fabric_name,'/api/studio/assets/'||d.atlas_id::text,'/api/studio/assets/'||d.atlas_id::text,true,auth.uid(),snapshot) returning id into design;
 update public.studio_drafts set status='published',published_design_id=design,updated_at=now() where id=draft;
 if d.request_id is not null then update public.custom_design_requests set status='approved' where id=d.request_id; end if;
 return design;
end $$;
revoke all on function public.studio_publish(uuid,integer,numeric,text,text) from public,anon;
grant execute on function public.studio_publish(uuid,integer,numeric,text,text) to authenticated;
create or replace function private.pin_studio_order() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ begin
 if new.design_id is not null then select studio_snapshot into new.studio_snapshot from public.designs where id=new.design_id; end if; return new; end $$;
drop trigger if exists studio_order_snapshot on public.order_items;
create trigger studio_order_snapshot before insert on public.order_items for each row execute function private.pin_studio_order();
commit;
