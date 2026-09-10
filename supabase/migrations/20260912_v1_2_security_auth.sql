-- Tailoring Shop v1.2 security/authentication upgrade.
-- Apply AFTER v1.1 schema + migrations when upgrading an existing project.
begin;

-- Secure-by-default demo payment switch. Keep false for any real deployment.
create table if not exists public.app_settings (
  id text primary key check (id = 'default'),
  demo_payments_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.app_settings(id, demo_payments_enabled) values ('default', false)
on conflict (id) do nothing;
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;
grant select on public.app_settings to authenticated;
drop policy if exists "authenticated read app settings" on public.app_settings;
create policy "authenticated read app settings" on public.app_settings for select to authenticated using (true);

alter table public.orders
  add column if not exists preferred_payment_method text
  check (preferred_payment_method in ('shop','bank','ewallet','card'));

-- RLS helper lives outside exposed API schemas. It is callable by policies, not via REST RPC.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_role() returns public.user_role
language sql stable security definer set search_path='' as $$
  select coalesce(
    (select p.role from public.profiles p where p.id=(select auth.uid())),
    'customer'::public.user_role
  );
$$;
revoke all on function private.current_role() from public, anon, authenticated;
grant execute on function private.current_role() to authenticated;

-- Harden trigger functions by pinning search_path and removing direct execute privileges.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'),''), split_part(new.email,'@',1)),120),
    'customer'
  ) on conflict (id) do nothing;
  return new;
end; $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create or replace function public.log_audit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.audit_logs(actor_id, action, entity_table, entity_id, old_data, new_data)
  values(
    auth.uid(), TG_OP, TG_TABLE_NAME,
    coalesce((case when TG_OP='DELETE' then old.id::text else new.id::text end), null),
    case when TG_OP in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when TG_OP in ('INSERT','UPDATE') then to_jsonb(new) else null end
  );
  return coalesce(new,old);
end; $$;
revoke all on function public.log_audit() from public, anon, authenticated;

create or replace function public.log_order_status_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if TG_OP='INSERT' then
    insert into public.order_status_history(order_id,from_status,to_status,note,changed_by)
    values(new.id,null,new.status,'Order placed',auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.order_status_history(order_id,from_status,to_status,note,changed_by)
    values(new.id,old.status,new.status,coalesce(current_setting('app.status_note',true),''),auth.uid());
  end if;
  return new;
end; $$;
revoke all on function public.log_order_status_change() from public, anon, authenticated;

-- RLS performance indexes for ownership/relationship checks.
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_customers_auth_user on public.customers(auth_user_id);
create index if not exists idx_measurements_customer on public.measurement_profiles(customer_id);
create index if not exists idx_designs_published on public.designs(is_published);
create index if not exists idx_reviews_design on public.design_reviews(design_id);
create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_assigned on public.orders(assigned_to);
create index if not exists idx_order_items_order on public.order_items(order_id);
create index if not exists idx_history_order on public.order_status_history(order_id);
create index if not exists idx_inventory_tx_item on public.inventory_transactions(inventory_item_id);
create index if not exists idx_inventory_tx_order on public.inventory_transactions(order_id);
create index if not exists idx_fittings_order on public.fittings(order_id);
create index if not exists idx_payments_order on public.payments(order_id);

-- Replace v1.1 policies with equivalent policies backed by the non-exposed role helper.
drop policy if exists "profiles read own or staff" on public.profiles;
drop policy if exists "profiles update own" on public.profiles;
drop policy if exists "designs read" on public.designs;
drop policy if exists "designs manage" on public.designs;
drop policy if exists "reviews read" on public.design_reviews;
drop policy if exists "reviews create own" on public.design_reviews;
drop policy if exists "reviews update own" on public.design_reviews;
drop policy if exists "customers staff manage" on public.customers;
drop policy if exists "customers own read" on public.customers;
drop policy if exists "measurements staff manage" on public.measurement_profiles;
drop policy if exists "measurements own read" on public.measurement_profiles;
drop policy if exists "orders staff manage" on public.orders;
drop policy if exists "orders own read" on public.orders;
drop policy if exists "order items staff manage" on public.order_items;
drop policy if exists "order items own read" on public.order_items;
drop policy if exists "history staff manage" on public.order_status_history;
drop policy if exists "history own read" on public.order_status_history;
drop policy if exists "fittings staff manage" on public.fittings;
drop policy if exists "fittings own read" on public.fittings;
drop policy if exists "payments staff manage" on public.payments;
drop policy if exists "payments own read" on public.payments;
drop policy if exists "inventory read staff" on public.inventory_items;
drop policy if exists "inventory manage admin" on public.inventory_items;
drop policy if exists "stock transactions staff" on public.inventory_transactions;
drop policy if exists "suppliers staff read" on public.suppliers;
drop policy if exists "suppliers admin manage" on public.suppliers;
drop policy if exists "audit admin read" on public.audit_logs;

create policy "profiles read own or staff" on public.profiles for select to authenticated
  using (id=(select auth.uid()) or (select private.current_role()) in ('owner','admin','staff'));
create policy "profiles update own" on public.profiles for update to authenticated
  using (id=(select auth.uid())) with check (id=(select auth.uid()));

create policy "designs read" on public.designs for select to authenticated
  using (is_published or (select private.current_role()) in ('owner','admin','staff'));
create policy "designs manage" on public.designs for all to authenticated
  using ((select private.current_role()) in ('owner','admin'))
  with check ((select private.current_role()) in ('owner','admin'));
create policy "reviews read" on public.design_reviews for select to authenticated
  using (is_visible or (select private.current_role()) in ('owner','admin'));
create policy "reviews create own" on public.design_reviews for insert to authenticated
  with check (author_id=(select auth.uid()));
create policy "reviews update own" on public.design_reviews for update to authenticated
  using (author_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin'))
  with check (author_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin'));

create policy "customers staff manage" on public.customers for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "customers own read" on public.customers for select to authenticated
  using (auth_user_id=(select auth.uid()));
create policy "measurements staff manage" on public.measurement_profiles for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "measurements own read" on public.measurement_profiles for select to authenticated
  using (exists(select 1 from public.customers c where c.id=customer_id and c.auth_user_id=(select auth.uid())));
create policy "orders staff manage" on public.orders for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "orders own read" on public.orders for select to authenticated
  using (exists(select 1 from public.customers c where c.id=customer_id and c.auth_user_id=(select auth.uid())));
create policy "order items staff manage" on public.order_items for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "order items own read" on public.order_items for select to authenticated
  using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=(select auth.uid())));
create policy "history staff manage" on public.order_status_history for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "history own read" on public.order_status_history for select to authenticated
  using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=(select auth.uid())));
create policy "fittings staff manage" on public.fittings for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "fittings own read" on public.fittings for select to authenticated
  using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=(select auth.uid())));
create policy "payments staff manage" on public.payments for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "payments own read" on public.payments for select to authenticated
  using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=(select auth.uid())));
create policy "inventory read staff" on public.inventory_items for select to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'));
create policy "inventory manage admin" on public.inventory_items for all to authenticated
  using ((select private.current_role()) in ('owner','admin'))
  with check ((select private.current_role()) in ('owner','admin'));
create policy "stock transactions staff" on public.inventory_transactions for all to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'))
  with check ((select private.current_role()) in ('owner','admin','staff'));
create policy "suppliers staff read" on public.suppliers for select to authenticated
  using ((select private.current_role()) in ('owner','admin','staff'));
create policy "suppliers admin manage" on public.suppliers for all to authenticated
  using ((select private.current_role()) in ('owner','admin'))
  with check ((select private.current_role()) in ('owner','admin'));
create policy "audit admin read" on public.audit_logs for select to authenticated
  using ((select private.current_role()) in ('owner','admin'));

-- Direct writes to operational tables stay disabled; all business mutations pass through atelier_mutate.
revoke insert, update, delete on public.customers, public.measurement_profiles,
  public.designs, public.design_reviews, public.suppliers, public.inventory_items,
  public.orders, public.order_items, public.order_status_history,
  public.inventory_transactions, public.fittings, public.payments, public.audit_logs
  from anon, authenticated;

-- Column privileges prevent profile owners from ever inserting/deleting profiles or writing their role directly.
revoke insert, delete on public.profiles from anon, authenticated;
revoke update on public.profiles from authenticated;
grant update(display_name, phone) on public.profiles to authenticated;

create or replace function public.atelier_mutate(command jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  actor_role public.user_role;
  actor_aal text := coalesce(auth.jwt()->>'aal','aal1');
  operation text := command->>'type';
  d jsonb := command->'data';
  rid uuid;
  cid uuid;
  oid uuid;
  did uuid;
  item_id uuid;
  o public.orders%rowtype;
  design public.designs%rowtype;
  existing_role public.user_role;
  stage public.order_status;
  stages text[] := array['confirmed','payment_received','measurements_confirmed','cutting','sewing','fitting','finishing','ready','completed'];
  amount numeric;
  received numeric;
  price numeric;
  qty numeric;
  on_hand numeric;
  reserved numeric;
  order_reserved numeric;
  movement text;
  payment_status text;
  method text;
  allow_demo_payment boolean := false;
begin
  if actor is null then raise exception 'Sign in to continue.'; end if;
  select role into actor_role from public.profiles where id=actor;
  if actor_role is null then raise exception 'Account profile not found.'; end if;
  -- Serializes conflicting balance checks and writes, including retry requests.
  perform pg_advisory_xact_lock(728314901);
  if operation in ('customer.save','measurement.save','fitting.save','delete','order.status','order.update','payment.record','stock.record') and actor_role='customer' then
    raise exception 'Staff access required.';
  end if;
  if operation in ('supplier.save','inventory.save','design.save','review.moderate') and actor_role not in ('owner','admin') then
    raise exception 'Administrator access required.';
  end if;
  if (operation in ('supplier.save','inventory.save','design.save','review.moderate','profile.role')
      or (operation='delete' and command->>'table'='suppliers')) and actor_aal <> 'aal2' then
    raise exception 'Two-factor verification is required for this administrator action.';
  end if;
  if operation like '%.save' and operation <> 'review.save' then
    rid := (d->>'id')::uuid;
    if rid is null then raise exception 'Record ID required.'; end if;
  else
    rid := (command->>'id')::uuid;
    if rid is null then raise exception 'Request ID required.'; end if;
  end if;

  case operation
  when 'customer.save' then
    if length(trim(coalesce(d->>'full_name',''))) not between 2 and 200 or length(coalesce(d->>'phone','')) not between 7 and 40 or length(coalesce(d->>'email','')) > 254 or length(coalesce(d->>'address','')) > 2000 then raise exception 'Enter valid customer details.'; end if;
    if nullif(d->>'auth_user_id','') is not null and not exists(
      select 1 from public.profiles p where p.id=(d->>'auth_user_id')::uuid and p.role='customer'
    ) then raise exception 'Only customer accounts can be linked to customer records.'; end if;
    insert into public.customers(id,full_name,phone,email,address,auth_user_id,created_by)
    values(rid,trim(d->>'full_name'),d->>'phone',d->>'email',d->>'address',nullif(d->>'auth_user_id','')::uuid,actor)
    on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,email=excluded.email,address=excluded.address,auth_user_id=excluded.auth_user_id,updated_at=now();
  when 'measurement.save' then
    if length(trim(coalesce(d->>'name',''))) not between 2 and 120 or length(trim(coalesce(d->>'garment_type',''))) not between 2 and 120
      or length(coalesce(d->>'notes','')) > 2000
      or not coalesce((d->'measurements'->>'chest')::numeric between 20 and 80,false)
      or not coalesce((d->'measurements'->>'waist')::numeric between 18 and 80,false)
      or not coalesce((d->'measurements'->>'shoulder')::numeric between 8 and 35,false)
      or not coalesce((d->'measurements'->>'sleeve')::numeric between 10 and 45,false)
      or not coalesce((d->'measurements'->>'length')::numeric between 15 and 70,false)
      then raise exception 'Invalid measurement profile.'; end if;
    if exists(select 1 from public.order_items where measurement_profile_id=rid) and exists(select 1 from public.measurement_profiles where id=rid and customer_id<>(d->>'customer_id')::uuid) then raise exception 'Cannot reassign measurements used by an order.'; end if;
    insert into public.measurement_profiles(id,customer_id,name,garment_type,measurements,notes)
    values(rid,(d->>'customer_id')::uuid,trim(d->>'name'),d->>'garment_type',d->'measurements',d->>'notes')
    on conflict(id) do update set customer_id=excluded.customer_id,name=excluded.name,garment_type=excluded.garment_type,measurements=excluded.measurements,notes=excluded.notes,updated_at=now();
  when 'supplier.save' then
    if length(trim(coalesce(d->>'name',''))) not between 2 and 200 or length(coalesce(d->>'contact_person','')) > 200 or length(coalesce(d->>'phone','')) > 40 or length(coalesce(d->>'email','')) > 254 or length(coalesce(d->>'notes','')) > 2000 or not coalesce((d->>'lead_time_days')::int between 0 and 365,false) then raise exception 'Invalid supplier details.'; end if;
    insert into public.suppliers(id,name,contact_person,phone,email,lead_time_days,notes)
    values(rid,trim(d->>'name'),d->>'contact_person',d->>'phone',d->>'email',(d->>'lead_time_days')::int,d->>'notes')
    on conflict(id) do update set name=excluded.name,contact_person=excluded.contact_person,phone=excluded.phone,email=excluded.email,lead_time_days=excluded.lead_time_days,notes=excluded.notes;
  when 'inventory.save' then
    if length(trim(coalesce(d->>'sku',''))) not between 2 and 80 or length(trim(coalesce(d->>'name',''))) not between 2 and 200
      or length(coalesce(d->>'category','')) > 120 or length(trim(coalesce(d->>'unit',''))) not between 1 and 40
      or not coalesce((d->>'default_cost')::numeric between 0 and 10000000,false)
      or not coalesce((d->>'reorder_level')::numeric between 0 and 1000000,false) then raise exception 'Invalid inventory item.'; end if;
    insert into public.inventory_items(id,sku,name,category,unit,reorder_level,default_cost,supplier_id,is_active)
    values(rid,trim(d->>'sku'),trim(d->>'name'),d->>'category',d->>'unit',(d->>'reorder_level')::numeric,(d->>'default_cost')::numeric,nullif(d->>'supplier_id','')::uuid,coalesce((d->>'is_active')::boolean,true))
    on conflict(id) do update set sku=excluded.sku,name=excluded.name,category=excluded.category,unit=excluded.unit,reorder_level=excluded.reorder_level,default_cost=excluded.default_cost,supplier_id=excluded.supplier_id,is_active=excluded.is_active,updated_at=now();
  when 'design.save' then
    if length(trim(coalesce(d->>'name',''))) not between 2 and 200 or length(trim(coalesce(d->>'description',''))) not between 10 and 5000
      or length(coalesce(d->>'category','')) > 120 or length(coalesce(d->>'fabric','')) > 200
      or length(coalesce(d->>'front_asset_path','')) > 1000 or length(coalesce(d->>'back_asset_path','')) > 1000 or length(coalesce(d->>'model_asset_path','')) > 1000
      or not coalesce((d->>'base_price')::numeric between 0.01 and 10000000,false)
      or jsonb_typeof(d->'available_sizes') <> 'array' or coalesce(jsonb_array_length(d->'available_sizes'),0)=0
      or exists(select 1 from jsonb_array_elements_text(d->'available_sizes') s where s not in ('XS','S','M','L','XL','XXL'))
      then raise exception 'Invalid design details.'; end if;
    insert into public.designs(id,name,category,description,base_price,fabric,front_asset_path,back_asset_path,model_asset_path,is_published,available_sizes,created_by)
    values(rid,trim(d->>'name'),d->>'category',d->>'description',(d->>'base_price')::numeric,d->>'fabric',d->>'front_asset_path',d->>'back_asset_path',d->>'model_asset_path',(d->>'is_published')::boolean,array(select jsonb_array_elements_text(d->'available_sizes')),actor)
    on conflict(id) do update set name=excluded.name,category=excluded.category,description=excluded.description,base_price=excluded.base_price,fabric=excluded.fabric,front_asset_path=excluded.front_asset_path,back_asset_path=excluded.back_asset_path,model_asset_path=excluded.model_asset_path,is_published=excluded.is_published,available_sizes=excluded.available_sizes,updated_at=now();
  when 'fitting.save' then
    select * into o from public.orders where id=(d->>'order_id')::uuid;
    if not found then raise exception 'Order not found.'; end if;
    if d->>'status'='scheduled' and o.status in ('completed','cancelled') then raise exception 'Cannot schedule a closed order.'; end if;
    if d->>'status'='scheduled' and (d->>'scheduled_at')::timestamptz <= now() then raise exception 'Scheduled fitting must be in the future.'; end if;
    if length(coalesce(d->>'notes','')) > 2000 or length(coalesce(d->>'adjustment_notes','')) > 2000 then raise exception 'Fitting notes are too long.'; end if;
    insert into public.fittings(id,order_id,scheduled_at,status,notes,adjustment_notes,created_by)
    values(rid,o.id,(d->>'scheduled_at')::timestamptz,d->>'status',d->>'notes',d->>'adjustment_notes',actor)
    on conflict(id) do update set order_id=excluded.order_id,scheduled_at=excluded.scheduled_at,status=excluded.status,notes=excluded.notes,adjustment_notes=excluded.adjustment_notes;
  when 'delete' then
    case command->>'table'
      when 'customers' then
        if exists(select 1 from public.orders where customer_id=rid) or exists(select 1 from public.measurement_profiles where customer_id=rid) then raise exception 'Customer has orders or measurements.'; end if;
        delete from public.customers where id=rid;
      when 'measurement_profiles' then
        if exists(select 1 from public.order_items where measurement_profile_id=rid) then raise exception 'Measurements are used by an order.'; end if;
        delete from public.measurement_profiles where id=rid;
      when 'suppliers' then
        if actor_role not in ('owner','admin') then raise exception 'Administrator access required.'; end if;
        if exists(select 1 from public.inventory_items where supplier_id=rid) then raise exception 'Supplier is assigned to inventory.'; end if;
        delete from public.suppliers where id=rid;
      when 'fittings' then delete from public.fittings where id=rid;
      else raise exception 'Deletion not allowed.';
    end case;
  when 'order.create' then
    if length(coalesce(command->>'notes','')) > 2000 then raise exception 'Order notes are too long.'; end if;
    if exists(select 1 from public.orders where id=rid) then
      if actor_role='customer' and not exists(select 1 from public.orders x join public.customers c on c.id=x.customer_id where x.id=rid and c.auth_user_id=actor) then raise exception 'Order belongs to another customer.'; end if;
      return jsonb_build_object('id',rid);
    end if;
    did := nullif(command->>'design_id','')::uuid;
    if did is not null then
      select * into design from public.designs where id=did and is_published;
      if not found then raise exception 'Design unavailable.'; end if;
      if not (command->>'size'=any(design.available_sizes)) then raise exception 'Size unavailable.'; end if;
      price := design.base_price;
    else
      if jsonb_typeof(command->'custom') is distinct from 'object' or length(trim(coalesce(command->'custom'->>'name',''))) not between 2 and 200
        or length(coalesce(command->'custom'->>'category','')) > 120 or length(coalesce(command->'custom'->>'fabric','')) > 200
        or length(coalesce(command->'custom'->>'notes','')) > 2000
        or coalesce(command->'custom'->>'front','') !~ ('^asset://custom-artwork/'||actor::text||'/[A-Za-z0-9._/-]+$')
        or coalesce(command->'custom'->>'back','') !~ ('^asset://custom-artwork/'||actor::text||'/[A-Za-z0-9._/-]+$')
        or position('..' in coalesce(command->'custom'->>'front','')) > 0
        or position('..' in coalesce(command->'custom'->>'back','')) > 0
        then raise exception 'Complete the custom design using artwork uploaded by this account.'; end if;
      price := 2200;
    end if;
    qty := (command->>'quantity')::numeric;
    if not coalesce(qty between 1 and 100 and qty=trunc(qty),false) then raise exception 'Quantity must be 1 to 100.'; end if;
    if not coalesce(command->>'size' in ('XS','S','M','L','XL','XXL'),false) then raise exception 'Invalid size.'; end if;
    if (command->>'due_date')::date < current_date then raise exception 'Requested due date is in the past.'; end if;
    cid := nullif(command->>'customer_id','')::uuid;
    if cid is null and actor_role='customer' then select id into cid from public.customers where auth_user_id=actor; end if;
    if cid is not null then
      if not exists(select 1 from public.customers where id=cid and (actor_role<>'customer' or auth_user_id=actor)) then raise exception 'Customer not accessible.'; end if;
    else
      if length(trim(coalesce(command->>'customerName',''))) not between 2 and 200 or length(coalesce(command->>'phone','')) not between 7 and 40 then raise exception 'Enter customer name and phone.'; end if;
      insert into public.customers(full_name,phone,auth_user_id,created_by)
      values(trim(command->>'customerName'),command->>'phone',case when actor_role='customer' then actor else null end,actor) returning id into cid;
    end if;
    if nullif(command->>'measurement_profile_id','') is not null and not exists(select 1 from public.measurement_profiles where id=(command->>'measurement_profile_id')::uuid and customer_id=cid) then raise exception 'Measurements must belong to this customer.'; end if;
    method := command->>'method';
    if method not in ('shop','bank','ewallet','card') then raise exception 'Invalid payment method.'; end if;
    select demo_payments_enabled into allow_demo_payment from public.app_settings where id='default';
    if coalesce((command->>'simulate')::boolean,false) and not coalesce(allow_demo_payment,false) then
      raise exception 'Demo payments are disabled for this deployment.';
    end if;
    if coalesce((command->>'simulate')::boolean,false) and method='shop' then
      raise exception 'Choose a digital payment method for payment simulation.';
    end if;
    insert into public.orders(id,order_number,customer_id,subtotal,due_date,notes,created_by,preferred_payment_method)
    values(rid,'ORD-'||to_char(now(),'YYYY')||'-'||upper(left(rid::text,8)),cid,price*qty,(command->>'due_date')::date,command->>'notes',actor,method);
    insert into public.order_items(order_id,design_id,garment_type,selected_size,measurement_profile_id,quantity,unit_price,custom_design,instructions)
    values(rid,did,coalesce(design.name,command->'custom'->>'name'),command->>'size',nullif(command->>'measurement_profile_id','')::uuid,qty::int,price,case when did is null then command->'custom' else null end,command->>'notes');
    if coalesce((command->>'simulate')::boolean,false) then
      insert into public.payments(order_id,amount,method,reference,status,provider,received_by,request_id,metadata)
      values(rid,price*qty,method,'DEMO-'||upper(left(rid::text,8)),'paid','demo',actor,gen_random_uuid(),jsonb_build_object('simulation',true));
      perform set_config('app.status_note','Demo digital payment recorded',true);
      update public.orders set status='payment_received',updated_at=now() where id=rid;
    end if;
  when 'order.update' then
    select * into o from public.orders where id=rid;
    if not found then raise exception 'Order not found.'; end if;
    if o.status in ('completed','cancelled') then raise exception 'Closed orders cannot be edited.'; end if;
    if (command->>'due_date')::date < current_date then raise exception 'Due date cannot be in the past.'; end if;
    if length(coalesce(command->>'notes','')) > 2000 then raise exception 'Production notes are too long.'; end if;
    if nullif(command->>'assigned_to','') is not null and not exists(select 1 from public.profiles where id=(command->>'assigned_to')::uuid and role in ('owner','admin','staff')) then raise exception 'Choose a staff account.'; end if;
    update public.orders set due_date=(command->>'due_date')::date,notes=command->>'notes',assigned_to=nullif(command->>'assigned_to','')::uuid,updated_at=now() where id=rid;
  when 'order.status' then
    select * into o from public.orders where id=rid for update;
    if not found then raise exception 'Order not found.'; end if;
    stage := (command->>'status')::public.order_status;
    if o.status in ('completed','cancelled') then raise exception 'Closed orders cannot change status.'; end if;
    if stage <> 'cancelled' and array_position(stages,stage::text) is distinct from array_position(stages,o.status::text)+1 then raise exception 'Move to the next production stage.'; end if;
    select coalesce(sum(case when status in ('paid','deposit') then payments.amount when status='refunded' then -payments.amount else 0 end),0) into received from public.payments where order_id=o.id;
    if stage in ('payment_received','completed') and received<o.total then raise exception 'Record the outstanding payment first.'; end if;
    perform set_config('app.status_note',coalesce(command->>'notes',''),true);
    update public.orders set status=stage,updated_at=now() where id=rid;
    if stage in ('completed','cancelled') then
      insert into public.inventory_transactions(inventory_item_id,order_id,transaction_type,quantity,notes,created_by)
      select inventory_item_id,rid,'release',sum(case when transaction_type='reserve' then quantity when transaction_type in ('release','consume') then -quantity else 0 end),'Order closed; reservation released',actor
      from public.inventory_transactions where order_id=rid group by inventory_item_id
      having sum(case when transaction_type='reserve' then quantity when transaction_type in ('release','consume') then -quantity else 0 end)>0;
      update public.fittings set status='cancelled' where order_id=rid and status='scheduled';
    end if;
  when 'payment.record' then
    if exists(select 1 from public.payments where request_id=rid) then return jsonb_build_object('id',rid); end if;
    select * into o from public.orders where id=(command->>'order_id')::uuid for update;
    if not found then raise exception 'Order not found.'; end if;
    amount := (command->>'amount')::numeric;
    if not coalesce(amount between 0.01 and 10000000 and amount=round(amount,2),false) then raise exception 'Invalid amount.'; end if;
    payment_status := command->>'status'; method := command->>'method';
    if not coalesce(payment_status in ('paid','failed','refunded'),false) or not coalesce(method in ('shop','bank','ewallet','card'),false) then raise exception 'Invalid payment details.'; end if;
    if command->>'provider' <> 'manual' then raise exception 'Only verified manual receipts can be recorded from this form.'; end if;
    if length(coalesce(command->>'reference','')) > 200 then raise exception 'Payment reference is too long.'; end if;
    select coalesce(sum(case when status in ('paid','deposit') then payments.amount when status='refunded' then -payments.amount else 0 end),0) into received from public.payments where order_id=o.id;
    if payment_status='refunded' and amount>received then raise exception 'Refund exceeds received payments.'; end if;
    if payment_status='paid' and amount>o.total-received then raise exception 'Payment exceeds outstanding balance.'; end if;
    if payment_status <> 'refunded' and o.status='cancelled' then raise exception 'Cannot collect on a cancelled order.'; end if;
    insert into public.payments(order_id,amount,method,reference,status,provider,received_by,request_id)
    values(o.id,amount,method,command->>'reference',payment_status,'manual',actor,rid);
  when 'stock.record' then
    if exists(select 1 from public.inventory_transactions where request_id=rid) then return jsonb_build_object('id',rid); end if;
    item_id := (command->>'inventory_item_id')::uuid; oid := nullif(command->>'order_id','')::uuid;
    if not exists(select 1 from public.inventory_items where id=item_id and is_active) then raise exception 'Select an active inventory item.'; end if;
    qty := (command->>'quantity')::numeric; movement := command->>'transaction_type';
    if not coalesce(qty>0 and qty<=1000000 and qty=round(qty,3),false) then raise exception 'Invalid quantity (up to 3 decimal places).'; end if;
    if nullif(command->>'unit_cost','') is not null and not coalesce((command->>'unit_cost')::numeric between 0 and 10000000,false) then raise exception 'Invalid unit cost.'; end if;
    if not coalesce(movement in ('purchase','reserve','release','consume','adjustment_in','adjustment_out','return'),false) then raise exception 'Invalid stock movement.'; end if;
    if length(coalesce(command->>'notes','')) > 2000 then raise exception 'Stock note is too long.'; end if;
    select coalesce(sum(case when transaction_type in ('opening','purchase','adjustment_in','return') then quantity when transaction_type in ('consume','adjustment_out') then -quantity else 0 end),0),
      coalesce(sum(case when transaction_type='reserve' then quantity when transaction_type in ('release','consume') then -quantity else 0 end),0)
      into on_hand,reserved from public.inventory_transactions where inventory_item_id=item_id;
    if movement in ('reserve','release','consume') then
      if oid is null or not exists(select 1 from public.orders where id=oid and status not in ('completed','cancelled')) then raise exception 'Choose an active order.'; end if;
      select coalesce(sum(case when transaction_type='reserve' then quantity when transaction_type in ('release','consume') then -quantity else 0 end),0) into order_reserved from public.inventory_transactions where inventory_item_id=item_id and order_id=oid;
      if movement='reserve' and qty>on_hand-reserved or movement in ('release','consume') and qty>order_reserved then raise exception 'Insufficient available or reserved stock.'; end if;
    end if;
    if movement='adjustment_out' and qty>on_hand-reserved then raise exception 'Cannot remove reserved or unavailable stock.'; end if;
    insert into public.inventory_transactions(inventory_item_id,order_id,transaction_type,quantity,unit_cost,notes,created_by,request_id)
    values(item_id,oid,movement,qty,(command->>'unit_cost')::numeric,command->>'notes',actor,rid);
  when 'review.save' then
    did := (command->>'design_id')::uuid;
    if not exists(select 1 from public.designs where id=did and is_published) then raise exception 'Design unavailable.'; end if;
    if not coalesce((command->>'rating')::int between 1 and 5,false) or length(trim(coalesce(command->>'comment',''))) not between 3 and 1200 then raise exception 'Invalid review.'; end if;
    insert into public.design_reviews(id,design_id,author_id,rating,comment)
    values(rid,did,actor,(command->>'rating')::int,trim(command->>'comment'))
    on conflict(design_id,author_id) where author_id is not null do update set rating=excluded.rating,comment=excluded.comment,updated_at=now();
  when 'review.moderate' then
    update public.design_reviews
      set is_visible=coalesce((command->>'is_visible')::boolean,false), updated_at=now()
      where id=rid;
    if not found then raise exception 'Review not found.'; end if;
  when 'profile.role' then
    if actor_role<>'owner' or rid=actor then raise exception 'Only an owner can change another user role.'; end if;
    select role into existing_role from public.profiles where id=rid;
    if not found then raise exception 'User not found.'; end if;
    if existing_role='owner' and (command->>'role') <> 'owner'
       and (select count(*) from public.profiles where role='owner') <= 1 then
      raise exception 'The final owner account cannot be demoted.';
    end if;
    update public.profiles set role=(command->>'role')::public.user_role,updated_at=now() where id=rid;
    insert into public.audit_logs(actor_id,action,entity_table,entity_id,old_data,new_data)
    values(actor,'profile.role','profiles',rid::text,jsonb_build_object('role',existing_role),jsonb_build_object('role',command->>'role'));
  else raise exception 'Unknown operation.';
  end case;
  return jsonb_build_object('id',rid);
end;
$$;
revoke all on function public.atelier_mutate(jsonb) from public,anon;
grant execute on function public.atelier_mutate(jsonb) to authenticated;


-- All application storage is private in v1.2. The app issues 5-minute signed URLs only after RLS authorizes the object.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
  ('design-assets','design-assets',false,1048576,array['image/png','image/jpeg','image/webp']),
  ('custom-artwork','custom-artwork',false,1048576,array['image/png','image/jpeg','image/webp']),
  ('garment-models','garment-models',false,10485760,array['model/gltf-binary','application/octet-stream'])
on conflict(id) do update set
  public=excluded.public,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

-- Remove permissive/legacy storage rules.
drop policy if exists "public design asset read" on storage.objects;
drop policy if exists "admins manage design assets" on storage.objects;
drop policy if exists "staff read garment models" on storage.objects;
drop policy if exists "customers upload artwork" on storage.objects;
drop policy if exists "published garment models read" on storage.objects;
drop policy if exists "v1.2 design asset read" on storage.objects;
drop policy if exists "v1.2 garment model read" on storage.objects;
drop policy if exists "v1.2 custom artwork read" on storage.objects;
drop policy if exists "v1.2 admin asset insert" on storage.objects;
drop policy if exists "v1.2 admin asset update" on storage.objects;
drop policy if exists "v1.2 admin asset delete" on storage.objects;
drop policy if exists "v1.2 customer artwork insert" on storage.objects;

create policy "v1.2 design asset read" on storage.objects for select to authenticated using (
  bucket_id='design-assets' and (
    (select private.current_role()) in ('owner','admin','staff') or exists(
      select 1 from public.designs d where d.is_published and (
        d.front_asset_path=storage.objects.name or d.back_asset_path=storage.objects.name or
        d.front_asset_path='asset://design-assets/'||storage.objects.name or d.back_asset_path='asset://design-assets/'||storage.objects.name
      )
    )
  )
);
create policy "v1.2 garment model read" on storage.objects for select to authenticated using (
  bucket_id='garment-models' and (
    (select private.current_role()) in ('owner','admin','staff') or exists(
      select 1 from public.designs d where d.is_published and (
        d.model_asset_path=storage.objects.name or d.model_asset_path='asset://garment-models/'||storage.objects.name
      )
    )
  )
);
create policy "v1.2 custom artwork read" on storage.objects for select to authenticated using (
  bucket_id='custom-artwork' and (
    (storage.foldername(name))[1]=(select auth.uid())::text or
    (select private.current_role()) in ('owner','admin','staff')
  )
);

create policy "v1.2 admin asset insert" on storage.objects for insert to authenticated with check (
  bucket_id in ('design-assets','garment-models') and
  (select private.current_role()) in ('owner','admin') and
  coalesce(auth.jwt()->>'aal','aal1')='aal2' and
  (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy "v1.2 admin asset update" on storage.objects for update to authenticated using (
  bucket_id in ('design-assets','garment-models') and
  (select private.current_role()) in ('owner','admin') and
  coalesce(auth.jwt()->>'aal','aal1')='aal2'
) with check (
  bucket_id in ('design-assets','garment-models') and
  (select private.current_role()) in ('owner','admin') and
  coalesce(auth.jwt()->>'aal','aal1')='aal2'
);
create policy "v1.2 admin asset delete" on storage.objects for delete to authenticated using (
  bucket_id in ('design-assets','garment-models') and
  (select private.current_role()) in ('owner','admin') and
  coalesce(auth.jwt()->>'aal','aal1')='aal2'
);
create policy "v1.2 customer artwork insert" on storage.objects for insert to authenticated with check (
  bucket_id='custom-artwork' and (storage.foldername(name))[1]=(select auth.uid())::text
);

-- Legacy public helper is no longer used by policies.
do $$ begin
  if to_regprocedure('public.current_role()') is not null then
    revoke all on function public.current_role() from public, anon, authenticated;
    drop function public.current_role();
  end if;
end $$;

commit;
