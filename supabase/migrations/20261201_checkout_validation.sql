-- Require an array even when jersey_details is omitted or explicitly null.
-- Apply after 20261129_bulk_jersey_details.sql.
begin;

do $migration$
declare
  definition text;
  updated text;
begin
  select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure)
    into definition;

  updated := replace(definition,
    $old$if jsonb_typeof(command->'jersey_details') <> 'array' or jsonb_array_length(command->'jersey_details') <> qty then$old$,
    $new$if jsonb_typeof(command->'jersey_details') is distinct from 'array' then
      raise exception 'Enter details for every jersey.';
    end if;
    if jsonb_array_length(command->'jersey_details') <> qty then$new$);

  if updated = definition then
    if position($check$jsonb_typeof(command->'jersey_details') is distinct from 'array'$check$ in definition) > 0 then
      return;
    end if;
    raise exception 'Apply 20261129_bulk_jersey_details.sql before checkout validation.';
  end if;

  execute updated;
end
$migration$;

commit;
