-- Fix enum-safe publication role checks without changing permissions or saved data.
-- private.current_role() returns public.user_role; an empty string is not a valid enum value.
begin;

create or replace function public.studio_variant_atlases(draft uuid,expected_revision integer,outputs jsonb) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare d public.studio_drafts; fit text; size_name text; ref text;
begin
 if auth.uid() is null or not coalesce(private.current_role() in ('owner','admin'),false) or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Admin MFA required'; end if;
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
 if auth.uid() is null or not coalesce(private.current_role() in ('owner','admin'),false) or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Admin MFA required'; end if;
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

commit;
