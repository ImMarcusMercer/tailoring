-- Additive dress styles. Historical documents/URLs and order snapshots stay pinned.
begin;
create or replace function private.studio_dress_style(style text) returns jsonb
language sql immutable set search_path=public,pg_temp as $style$
 select entry from jsonb_array_elements('[{"id":"sleeveless-basic","panels":["front","back","collar"]},{"id":"short-sleeve","panels":["front","back","collar","leftSleeve","rightSleeve","waistband"]},{"id":"long-sleeve","panels":["front","back","collar","leftSleeve","rightSleeve","leftCuff","rightCuff"]},{"id":"a-line","panels":["front","back","collar"]},{"id":"fit-and-flare","panels":["front","back","collar","leftSleeve","rightSleeve","waistband"]},{"id":"shift","panels":["front","back","collar","leftSleeve","rightSleeve"]},{"id":"sheath","panels":["front","back","collar"]},{"id":"polo","panels":["front","back","collar","leftSleeve","rightSleeve"]},{"id":"shirt-dress","panels":["front","back","collar","leftSleeve","rightSleeve","leftCuff","rightCuff","waistband"]},{"id":"empire-waist","panels":["front","back","collar","leftSleeve","rightSleeve","waistband"]},{"id":"maxi","panels":["front","back","collar","waistband"]},{"id":"midi","panels":["front","back","collar","leftSleeve","rightSleeve","waistband"]},{"id":"knee-length","panels":["front","back","collar","waistband"]}]'::jsonb) entry where entry->>'id'=style
$style$;
revoke all on function private.studio_dress_style(text) from public,anon,authenticated;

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
 if octet_length(editor::text)>1048576 or coalesce(editor->>'version','')<>'1' or coalesce(editor->>'templateVersion','')<>'retail-panels-v2-uv1' or coalesce(editor->>'mode','') not in ('A','B','C') or coalesce(editor->>'category','') not in ('Dress Shirt','Polo','T-Shirt','Jersey','Sleeveless Jersey','Blazer','Pants','Shorts','Dress') or coalesce(editor->>'size','') not in ('XS','S','M','L','XL','XXL') or coalesce(editor->>'sex','') not in ('male','female') or coalesce(jsonb_typeof(editor->'sources'),'')<>'array' or coalesce(jsonb_typeof(editor->'layers'),'')<>'array' or jsonb_array_length(editor->'sources')>24 or jsonb_array_length(editor->'layers')>80 then raise exception 'Invalid editor document'; end if;
 if editor ? 'dressStyle' and (jsonb_typeof(editor->'dressStyle')<>'string' or private.studio_dress_style(editor->>'dressStyle') is null or editor->>'category'<>'Dress' or editor->>'sex'<>'female') then raise exception 'Invalid dress style or incompatible fit'; end if;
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
  required_panels:=case editor->>'category' when 'Pants' then array['front','back','waistband'] when 'Shorts' then array['front','back','waistband'] when 'Sleeveless Jersey' then array['front','back','collar'] when 'Dress' then array['front','back','collar'] when 'Dress Shirt' then array['front','back','leftSleeve','rightSleeve','collar','leftCuff','rightCuff'] else array['front','back','leftSleeve','rightSleeve','collar'] end;
  if editor->>'dressStyle' is not null then select array_agg(value) into required_panels from jsonb_array_elements_text(private.studio_dress_style(editor->>'dressStyle')->'panels'); end if;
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
declare d public.studio_drafts; fit text; size_name text; ref text; fits text[]; expected_count integer;
begin
 if auth.uid() is null or not coalesce(private.current_role() in ('owner','admin'),false) or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Admin MFA required'; end if;
 select * into d from public.studio_drafts where id=draft for update;
 if d.id is null or d.status<>'approved' or d.revision<>expected_revision then raise exception 'Approve current revision first'; end if;
 fits:=case when d.document->>'category'='Dress' and private.studio_dress_style(d.document->>'dressStyle') is not null then array['female'] else array['male','female'] end;
 expected_count:=array_length(fits,1)*6;
 if jsonb_typeof(outputs) is distinct from 'object' then raise exception 'Fitted atlas outputs must be an object'; end if;
 if (select count(*) from jsonb_object_keys(outputs))<>expected_count then raise exception 'All % fitted atlas outputs are required',expected_count; end if;
 foreach fit in array fits loop foreach size_name in array array['XS','S','M','L','XL','XXL'] loop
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
 if (select count(*) from jsonb_object_keys(d.variant_atlases))<>(case when d.document->>'category'='Dress' and private.studio_dress_style(d.document->>'dressStyle') is not null then 6 else 12 end) then raise exception 'Generate all fitted atlas outputs before publishing'; end if;
 if price<=0 or price>10000000 or length(fabric_name)<2 or length(description_text)<10 then raise exception 'Enter existing shop price, fabric and description'; end if;
 -- Public catalog/order snapshots expose only the baked atlas and pinned fit.
 -- Originals and editable source documents stay in private draft revisions.
 snapshot:=jsonb_build_object('draftId',d.id,'revision',d.revision,'templateVersion',d.document->>'templateVersion','atlasUrl','/api/studio/assets/'||d.atlas_id::text,'variantAtlases',d.variant_atlases,'category',d.document->>'category');
 if d.document->>'dressStyle' is not null then snapshot:=snapshot||jsonb_build_object('dressStyle',d.document->>'dressStyle'); end if;
 insert into public.designs(name,category,description,base_price,fabric,front_asset_path,back_asset_path,is_published,created_by,studio_snapshot) values(d.name,d.document->>'category',description_text,price,fabric_name,'/api/studio/assets/'||d.atlas_id::text,'/api/studio/assets/'||d.atlas_id::text,true,auth.uid(),snapshot) returning id into design;
 update public.studio_drafts set status='published',published_design_id=design,updated_at=now() where id=draft;
 if d.request_id is not null then update public.custom_design_requests set status='approved' where id=d.request_id; end if;
 return design;
end $$;
revoke all on function public.studio_publish(uuid,integer,numeric,text,text) from public,anon;
grant execute on function public.studio_publish(uuid,integer,numeric,text,text) to authenticated;


commit;
