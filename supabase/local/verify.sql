-- Local-only smoke test. All fixture rows and claim settings are rolled back.
begin;
do $$ begin
  if coalesce(host(inet_server_addr()),'') not in ('127.0.0.1','::1')
     or to_regclass('local_dev.environment') is null then
    raise exception 'This smoke test requires the standalone local-test database.';
  end if;
  if auth.uid() is not null or auth.jwt() <> '{}'::jsonb then
    raise exception 'Anonymous local identity must be empty by default.';
  end if;
end $$;
select set_config('salapang.test.owner',gen_random_uuid()::text,true);
select set_config('salapang.test.other',gen_random_uuid()::text,true);
select set_config('salapang.test.atlas',gen_random_uuid()::text,true);
select set_config('salapang.test.draft',gen_random_uuid()::text,true);
insert into auth.users(id,email) values
 (current_setting('salapang.test.owner')::uuid,'local-owner@test.invalid'),
 (current_setting('salapang.test.other')::uuid,'local-other@test.invalid');
update public.profiles set role='owner' where id=current_setting('salapang.test.owner')::uuid;
insert into public.studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values
 (current_setting('salapang.test.atlas')::uuid,current_setting('salapang.test.owner')::uuid,
  current_setting('salapang.test.owner')||'/'||current_setting('salapang.test.atlas')||'.png','atlas','image/png',100,2048,2048);
select set_config('salapang.test.document','{"version":1,"templateVersion":"retail-panels-v2-uv1","category":"Jersey","sex":"male","size":"M","mode":"C","name":"Local SQL verification","baseColor":"#e5edf2","sources":[],"layers":[],"atlasConfirmed":false,"pattern":{"repeatCm":15,"rotation":0,"offsetX":0,"offsetY":0,"panels":["front","back","leftSleeve","rightSleeve","collar"]},"confirmedBlankPanels":[],"inputKind":"flat"}',true);
select set_config('request.jwt.claim.sub',current_setting('salapang.test.owner'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('salapang.test.owner'),'aal','aal2')::text,true);
set local role authenticated;
select public.studio_save(current_setting('salapang.test.draft')::uuid,0,current_setting('salapang.test.document')::jsonb,current_setting('salapang.test.atlas')::uuid,'draft','Local-only smoke test');
do $$ begin
  if not exists(select 1 from public.studio_drafts where id=current_setting('salapang.test.draft')::uuid) then
    raise exception 'Owner cannot reopen their local draft.';
  end if;
end $$;
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ declare denied boolean:=false; begin
  begin
    perform public.studio_save(current_setting('salapang.test.draft')::uuid,1,current_setting('salapang.test.document')::jsonb,current_setting('salapang.test.atlas')::uuid,'approved','Must fail without MFA');
  exception when others then
    if sqlerrm not ilike '%MFA%' then raise; end if;
    denied:=true;
  end;
  if not denied then raise exception 'MFA boundary failed.'; end if;
end $$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('salapang.test.other'),true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
set local role authenticated;
do $$ begin
  if exists(select 1 from public.studio_drafts where id=current_setting('salapang.test.draft')::uuid) then
    raise exception 'Cross-account draft isolation failed.';
  end if;
end $$;
rollback;
