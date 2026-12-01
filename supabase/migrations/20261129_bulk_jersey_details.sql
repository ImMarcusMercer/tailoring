-- Salapang Tailors: retain individual jersey details for bulk orders.
-- Apply after the existing v1.3 migrations.

begin;

alter table public.order_items
  add column if not exists jersey_details jsonb;

do $migration$
declare
  definition text;
  updated text;
begin
  select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure)
    into definition;

  updated := definition;
  updated := replace(updated,
    $old$custom_design,instructions)$old$,
    $new$custom_design,jersey_details,instructions)$new$);
  updated := replace(updated,
    $old$case when did is null then command->'custom' else null end,command->>'notes'$old$,
    $new$case when did is null then command->'custom' else null end,command->'jersey_details',command->>'notes'$new$);
  updated := replace(updated,
    $old$if not coalesce(command->>'size' in ('XS','S','M','L','XL','XXL'),false) then raise exception 'Invalid size.'; end if;$old$,
    $new$if not coalesce(command->>'size' in ('XS','S','M','L','XL','XXL'),false) then raise exception 'Invalid size.'; end if;
    if qty > 1 and (jsonb_typeof(command->'jersey_details') <> 'array' or jsonb_array_length(command->'jersey_details') <> qty) then
      raise exception 'Enter details for every jersey.';
    end if;
    if jsonb_typeof(command->'jersey_details') = 'array' and exists(
      select 1 from jsonb_array_elements(command->'jersey_details') as detail
      where length(trim(coalesce(detail->>'surname',''))) not between 1 and 40
        or coalesce(detail->>'jersey_number','') !~ '^[0-9]{1,2}$'
        or coalesce(detail->>'sex','') not in ('male','female','unisex')
        or coalesce(detail->>'size','') not in ('XS','S','M','L','XL','XXL')
    ) then
      raise exception 'Every jersey must have a valid size, surname, number, and sex.';
    end if;
    if did is not null and jsonb_typeof(command->'jersey_details') = 'array' and exists(
      select 1 from jsonb_array_elements(command->'jersey_details') as detail
      where not (detail->>'size' = any(design.available_sizes))
    ) then
      raise exception 'One or more jersey sizes are unavailable for this design.';
    end if;$new$);

  if updated = definition then
    raise exception 'Could not update atelier_mutate for bulk jersey details.';
  end if;

  execute updated;
end
$migration$;

commit;
