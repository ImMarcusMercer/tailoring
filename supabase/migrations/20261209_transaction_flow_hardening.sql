-- Forward-only workflow fixes. Existing orders, receipts and ledger rows are retained.
begin;

-- A customer may submit a brief, never its review decision or generated outputs.
revoke insert on public.custom_design_requests from authenticated;
grant insert(id,requester_id,name,category,description,colors,fabric,details)
 on public.custom_design_requests to authenticated;
drop policy if exists "custom requests submit" on public.custom_design_requests;
create policy "custom requests submit" on public.custom_design_requests for insert to authenticated
 with check(requester_id=(select auth.uid()) and status='submitted'
  and generated_image_path is null and model_asset_path is null and rejection_reason is null);

-- Successful new transactional requests retain their original intent. The row and
-- business write commit/roll back together under the existing transaction lock.
create table if not exists private.transaction_requests(
 operation text not null,
 request_id uuid not null,
 actor_id uuid not null,
 payload jsonb not null,
 created_at timestamptz not null default now(),
 primary key(operation,request_id)
);
revoke all on private.transaction_requests from public,anon,authenticated;

create or replace function private.guard_transaction(command jsonb,actor uuid,actor_role public.user_role,rid uuid)
 returns boolean language plpgsql security definer set search_path='' as $$
declare
 op text:=command->>'type'; d jsonb:=command->'data';
 saved private.transaction_requests; receipt public.payments; movement public.inventory_transactions;
 existing public.orders; customer_row public.customers; inventory_row public.inventory_items;
 oid uuid; item uuid; amount numeric; returned numeric; consumed numeric; received numeric;
begin
 if jsonb_typeof(command) is distinct from 'object' or octet_length(command::text)>1048576 then
  raise exception 'Invalid transaction request';
 end if;
 if length(coalesce(command->>'notes',''))>2000 then raise exception 'Transaction notes are too long'; end if;
 if op in ('order.create','payment.record','stock.record') then
  select * into saved from private.transaction_requests r where r.operation=op and r.request_id=rid;
  if found then
   if saved.actor_id<>actor or saved.payload<>command then raise exception 'Request ID already used for a different request; retry the original request or use a new ID'; end if;
   return true;
  end if;
  -- Old records predate the request journal. Compare their persisted intent
  -- instead of silently treating a changed payload as a successful retry.
  if op='payment.record' then
   select * into receipt from public.payments where request_id=rid;
   if found then
    if receipt.received_by is distinct from actor or not command @> jsonb_build_object(
     'order_id',receipt.order_id,'amount',receipt.amount,'method',receipt.method,
     'status',receipt.status,'reference',coalesce(receipt.reference,''),'provider',receipt.provider)
    then raise exception 'Request ID already used for a different payment'; end if;
    return true;
   end if;
  elsif op='stock.record' then
   select * into movement from public.inventory_transactions where request_id=rid;
   if found then
    if movement.created_by is distinct from actor or not command @> jsonb_build_object(
     'inventory_item_id',movement.inventory_item_id,'order_id',movement.order_id,
     'transaction_type',movement.transaction_type,'quantity',movement.quantity,
     'unit_cost',movement.unit_cost,'notes',coalesce(movement.notes,''))
    then raise exception 'Request ID already used for a different stock movement'; end if;
    return true;
   end if;
  else
   select * into existing from public.orders where id=rid;
   if found then
    if actor_role='customer' and not exists(select 1 from public.customers where id=existing.customer_id and auth_user_id=actor) then raise exception 'Order belongs to another customer'; end if;
    if existing.created_by is distinct from actor or existing.due_date::text is distinct from command->>'due_date'
     or coalesce(existing.notes,'') is distinct from coalesce(command->>'notes','')
     or existing.preferred_payment_method is distinct from command->>'method'
     or (nullif(command->>'customer_id','') is not null and existing.customer_id<>(command->>'customer_id')::uuid)
     or not exists(select 1 from public.order_items i where i.order_id=rid
      and i.design_id is not distinct from nullif(command->>'design_id','')::uuid
      and i.quantity=(command->>'quantity')::numeric and i.selected_size=command->>'size'
      and i.jersey_details is not distinct from command->'jersey_details'
      and i.measurement_profile_id is not distinct from nullif(command->>'measurement_profile_id','')::uuid)
    then raise exception 'Request ID already used for a different order'; end if;
    return true;
   end if;
  end if;
 end if;

 if op='customer.save' then
  select * into customer_row from public.customers where id=rid;
  if found and customer_row.auth_user_id is distinct from nullif(d->>'auth_user_id','')::uuid
   and not (actor_role in ('admin','owner') and coalesce(auth.jwt()->>'aal','')='aal2')
  then raise exception 'Changing an existing customer account link requires administrator MFA'; end if;
 elsif op in ('order.create','order.update') then
  if coalesce(command->>'due_date','') !~ '^\d{4}-\d{2}-\d{2}$' or
   (command->>'due_date')::date < (now() at time zone 'Asia/Manila')::date
  then raise exception 'Due date must be a valid shop calendar date today or later'; end if;
  if op='order.create' and not coalesce(command->>'method' in ('shop','bank','ewallet','card'),false) then raise exception 'Invalid payment method'; end if;
 elsif op='order.status' then
  if command->>'status'<>'cancelled' then
   select * into existing from public.orders where id=rid;
   select coalesce(sum(case when status in ('paid','deposit') then payments.amount when status='refunded' then -payments.amount else 0 end),0)
    into received from public.payments where order_id=rid;
   if existing.id is not null and received<existing.total then raise exception 'Record the outstanding payment first'; end if;
  end if;
 elsif op='payment.record' then
  if command->>'provider' is distinct from 'manual' then raise exception 'Only verified manual receipts can be recorded from this form'; end if;
  if command->>'method'<>'shop' and command->>'status' in ('paid','refunded') and trim(coalesce(command->>'reference',''))='' then raise exception 'Enter the verified digital payment or refund reference'; end if;
  if command->>'status' in ('paid','refunded') and trim(coalesce(command->>'reference',''))<>'' and exists(
   select 1 from public.payments p where p.status=command->>'status' and p.method=command->>'method'
    and lower(trim(p.reference))=lower(trim(command->>'reference')))
  then raise exception 'Payment reference already recorded for this method and transaction type'; end if;
 elsif op='inventory.save' then
  select * into inventory_row from public.inventory_items where id=rid;
  if found then
   if inventory_row.unit is distinct from d->>'unit' and exists(select 1 from public.inventory_transactions where inventory_item_id=rid)
    then raise exception 'Cannot change the unit of an item with ledger history; create a new item'; end if;
   if coalesce((d->>'is_active')::boolean,true)=false and (select coalesce(sum(case when transaction_type='reserve' then quantity when transaction_type in ('release','consume') then -quantity else 0 end),0) from public.inventory_transactions where inventory_item_id=rid)>0
    then raise exception 'Release or consume reserved stock before deactivating the item'; end if;
  end if;
 elsif op='stock.record' then
  oid:=nullif(command->>'order_id','')::uuid;item:=(command->>'inventory_item_id')::uuid;
  if command->>'transaction_type'='return' then
   if oid is null or not exists(select 1 from public.orders where id=oid) then raise exception 'Choose the order whose consumed stock is being returned'; end if;
   select coalesce(sum(case when transaction_type='consume' then quantity else 0 end),0),
    coalesce(sum(case when transaction_type='return' then quantity else 0 end),0)
    into consumed,returned from public.inventory_transactions where inventory_item_id=item and order_id=oid;
   if not coalesce((command->>'quantity')::numeric<=consumed-returned,false) then raise exception 'Return exceeds consumed stock remaining for this order'; end if;
  end if;
 elsif op='fitting.save' then
  if exists(select 1 from public.fittings where id=rid and order_id is distinct from (d->>'order_id')::uuid)
   then raise exception 'A fitting cannot be moved to another order; create a new fitting'; end if;
 end if;

 if op in ('inventory.save','design.save') then
  amount:=(d->>(case op when 'inventory.save' then 'default_cost' else 'base_price' end))::numeric;
  if amount is distinct from round(amount,2) then raise exception 'Money amounts support at most two decimal places'; end if;
 elsif op='stock.record' then
  amount:=(command->>'unit_cost')::numeric;
  if amount is null or amount is distinct from round(amount,2) then raise exception 'Unit cost requires a money amount with at most two decimal places'; end if;
 end if;
 if op in ('order.create','payment.record','stock.record') then
  insert into private.transaction_requests(operation,request_id,actor_id,payload) values(op,rid,actor,command);
 end if;
 return false;
end $$;
revoke all on function private.guard_transaction(jsonb,uuid,public.user_role,uuid) from public,anon,authenticated;

-- Preserve the latest RPC (including garment/guest migrations), inserting a
-- fail-closed preflight rather than replacing it with an older business version.
do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure) into definition;
 definition:=replace(definition,E'\r\n',E'\n');
 if position('private.guard_transaction(command,actor,actor_role,rid)' in definition)=0 then
  updated:=replace(definition,'  case op',E'  if private.guard_transaction(command,actor,actor_role,rid) then return jsonb_build_object(''id'',rid); end if;\n  case op');
  if updated=definition then raise exception 'Unrecognized transactional RPC; apply previous migrations first'; end if;
  definition:=updated;
 end if;
 -- Read permissions after taking the shared transaction lock, so a queued
 -- operation cannot reuse the role it had before an earlier demotion committed.
 definition:=replace(definition,E'  -- Serializes conflicting balance checks and writes, including retry requests.\n  perform pg_advisory_xact_lock(728314901);','');
 definition:=replace(definition,E'  perform pg_advisory_xact_lock(728314901);\n','');
 definition:=replace(definition,E'  select case when role::text=''designer''',E'  perform pg_advisory_xact_lock(728314901);\n  select case when role::text=''designer''');
 definition:=replace(definition,'p.role=''customer''','p.role::text in (''customer'',''designer'')');
 definition:=replace(definition,'where id=item_id and is_active','where id=item_id and (is_active or command->>''transaction_type'' in (''release'',''return''))');
 definition:=replace(definition,'< current_date','< (now() at time zone ''Asia/Manila'')::date');
 execute definition;
end $migration$;

-- Direct RPC callers must also supply real optimistic-lock revision tokens.
do $migration$
declare signature text; definition text; updated text;
begin
 foreach signature in array array['public.studio_save(uuid,integer,jsonb,uuid,text,text)','public.studio_variant_atlases(uuid,integer,jsonb)','public.studio_publish(uuid,integer,numeric,text,text)'] loop
  select pg_get_functiondef(signature::regprocedure) into definition;
  definition:=replace(definition,E'\r\n',E'\n');
  if position('expected_revision is null or expected_revision<0' in definition)=0 then
   updated:=replace(definition,E'begin\n',E'begin\n if expected_revision is null or expected_revision<0 then raise exception ''Revision token required''; end if;\n');
   if updated=definition then raise exception 'Unrecognized Studio RPC: %',signature; end if;
   execute updated;
  end if;
 end loop;
end $migration$;
commit;
