-- Publication prepares and commits the exact fitted outputs in one transaction.
begin;
do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('public.studio_publish(uuid,integer,numeric,text,text)'::regprocedure) into definition;
 if position('Invalid publication metadata' in definition)=0 then
  definition:=replace(definition,E'\r\n',E'\n');
  updated:=replace(definition,E'begin\n',E'begin\n if not coalesce(price between 0.01 and 10000000 and price=round(price,2),false) or length(trim(coalesce(fabric_name,''''))) not between 2 and 120 or length(trim(coalesce(description_text,''''))) not between 10 and 2000 then raise exception ''Invalid publication metadata''; end if;\n');
  if updated=definition then raise exception 'Unrecognized Studio publisher'; end if;
  execute updated;
 end if;
end $migration$;

create or replace function public.studio_publish_prepared(draft uuid,expected_revision integer,price numeric,fabric_name text,description_text text,outputs jsonb)
 returns uuid language plpgsql security invoker set search_path='' as $$
begin
 -- Both existing functions enforce reviewer role, MFA, revision and ownership.
 -- The draft row lock remains held across both calls until this RPC commits.
 perform public.studio_variant_atlases(draft,expected_revision,outputs);
 return public.studio_publish(draft,expected_revision,price,trim(fabric_name),trim(description_text));
end $$;
revoke all on function public.studio_publish_prepared(uuid,integer,numeric,text,text,jsonb) from public,anon;
grant execute on function public.studio_publish_prepared(uuid,integer,numeric,text,text,jsonb) to authenticated;
commit;
