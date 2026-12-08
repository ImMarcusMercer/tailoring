-- Preview metadata only. Existing artwork, model assets and order snapshots stay intact.
begin;
alter table public.designs add column if not exists catalog_pose text not null default 'neutral'
 check (catalog_pose in ('neutral','relaxed','staggered'));

do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure) into definition;
 if position('when ''design.pose'' then' in definition)=0 then
  updated:=replace(definition,'when ''design.save'' then',$case$
  when 'design.pose' then
    if actor_role not in ('admin','owner') or actor_aal<>'aal2' then raise exception 'Administrator MFA required'; end if;
    if command->>'pose' is null or command->>'pose' not in ('neutral','relaxed','staggered') then raise exception 'Invalid catalog pose'; end if;
    select * into design from public.designs where id=(command->>'id')::uuid for update;
    if not found then raise exception 'Design not found'; end if;
    if design.model_asset_path is not null and command->>'pose'<>'neutral' then raise exception 'Uploaded models keep their supplied pose'; end if;
    update public.designs set catalog_pose=command->>'pose' where id=design.id;
  when 'design.save' then$case$);
  if updated=definition then raise exception 'Unrecognized mutation RPC. Apply earlier migrations first'; end if;
  execute updated;
 end if;
 select pg_get_functiondef('public.guest_catalog()'::regprocedure) into definition;
 if position('''catalog_pose''' in definition)=0 then
  updated:=replace(definition,'''fabric'',d.fabric,','''fabric'',d.fabric,''catalog_pose'',d.catalog_pose,');
  if updated=definition then raise exception 'Unrecognized guest catalog. Apply guest migration first'; end if;
  execute updated;
 end if;
end $migration$;
commit;
