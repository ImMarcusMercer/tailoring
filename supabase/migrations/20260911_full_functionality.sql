-- Apply after schema.sql and 20260910_profile_permissions.sql.
-- All mutations use a single transaction with an explicit authorization boundary.
begin;
alter table public.payments add column if not exists request_id uuid unique;
alter table public.inventory_transactions add column if not exists request_id uuid unique;
create unique index if not exists customers_auth_unique on public.customers(auth_user_id) where auth_user_id is not null;
create unique index if not exists fitting_slot_unique on public.fittings(scheduled_at) where status='scheduled';

-- Prevent direct API writes from bypassing the transaction rules below.
revoke insert, update, delete on public.customers, public.measurement_profiles,
  public.designs, public.design_reviews, public.suppliers, public.inventory_items,
  public.orders, public.order_items, public.order_status_history,
  public.inventory_transactions, public.fittings, public.payments, public.audit_logs
  from anon, authenticated;
revoke update on public.profiles from authenticated;
grant update(display_name, phone) on public.profiles to authenticated;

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
drop trigger if exists order_status_history_trigger on public.orders;
create trigger order_status_history_trigger after insert or update of status on public.orders
for each row execute function public.log_order_status_change();

create or replace function public.atelier_mutate(command jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  actor_role public.user_role;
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
begin
  if actor is null then raise exception 'Sign in to continue.'; end if;
  select role into actor_role from public.profiles where id=actor;
  if actor_role is null then raise exception 'Account profile not found.'; end if;
  -- Serializes conflicting balance checks and writes, including retry requests.
  perform pg_advisory_xact_lock(728314901);
  if operation in ('customer.save','measurement.save','fitting.save','delete','order.status','order.update','payment.record','stock.record') and actor_role='customer' then
    raise exception 'Staff access required.';
  end if;
  if operation in ('supplier.save','inventory.save','design.save') and actor_role not in ('owner','admin') then
    raise exception 'Administrator access required.';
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
    if length(trim(coalesce(d->>'full_name',''))) < 2 or length(coalesce(d->>'phone','')) < 7 then raise exception 'Enter a name and valid contact number.'; end if;
    insert into public.customers(id,full_name,phone,email,address,auth_user_id,created_by)
    values(rid,trim(d->>'full_name'),d->>'phone',d->>'email',d->>'address',nullif(d->>'auth_user_id','')::uuid,actor)
    on conflict(id) do update set full_name=excluded.full_name,phone=excluded.phone,email=excluded.email,address=excluded.address,auth_user_id=excluded.auth_user_id,updated_at=now();
  when 'measurement.save' then
    if length(trim(coalesce(d->>'name',''))) < 2 or length(trim(coalesce(d->>'garment_type',''))) < 2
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
    if length(trim(coalesce(d->>'name',''))) < 2 or not coalesce((d->>'lead_time_days')::int between 0 and 365,false) then raise exception 'Invalid supplier details.'; end if;
    insert into public.suppliers(id,name,contact_person,phone,email,lead_time_days,notes)
    values(rid,trim(d->>'name'),d->>'contact_person',d->>'phone',d->>'email',(d->>'lead_time_days')::int,d->>'notes')
    on conflict(id) do update set name=excluded.name,contact_person=excluded.contact_person,phone=excluded.phone,email=excluded.email,lead_time_days=excluded.lead_time_days,notes=excluded.notes;
  when 'inventory.save' then
    if length(trim(coalesce(d->>'sku',''))) < 2 or length(trim(coalesce(d->>'name',''))) < 2 or length(trim(coalesce(d->>'unit',''))) < 1
      or not coalesce((d->>'default_cost')::numeric >= 0,false) or not coalesce((d->>'reorder_level')::numeric >= 0,false) then raise exception 'Invalid inventory item.'; end if;
    insert into public.inventory_items(id,sku,name,category,unit,reorder_level,default_cost,supplier_id,is_active)
    values(rid,trim(d->>'sku'),trim(d->>'name'),d->>'category',d->>'unit',(d->>'reorder_level')::numeric,(d->>'default_cost')::numeric,nullif(d->>'supplier_id','')::uuid,coalesce((d->>'is_active')::boolean,true))
    on conflict(id) do update set sku=excluded.sku,name=excluded.name,category=excluded.category,unit=excluded.unit,reorder_level=excluded.reorder_level,default_cost=excluded.default_cost,supplier_id=excluded.supplier_id,is_active=excluded.is_active,updated_at=now();
  when 'design.save' then
    if length(trim(coalesce(d->>'name',''))) < 2 or length(trim(coalesce(d->>'description',''))) < 10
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
      if jsonb_typeof(command->'custom') is distinct from 'object' or length(coalesce(command->'custom'->>'name','')) < 2
        or coalesce(command->'custom'->>'front','') !~ '^(https://|data:image/(png|jpeg|webp);base64,)'
        or coalesce(command->'custom'->>'back','') !~ '^(https://|data:image/(png|jpeg|webp);base64,)'
        then raise exception 'Complete the custom design first.'; end if;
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
      if length(trim(coalesce(command->>'customerName',''))) < 2 or length(coalesce(command->>'phone','')) < 7 then raise exception 'Enter customer name and phone.'; end if;
      insert into public.customers(full_name,phone,auth_user_id,created_by)
      values(trim(command->>'customerName'),command->>'phone',case when actor_role='customer' then actor else null end,actor) returning id into cid;
    end if;
    if nullif(command->>'measurement_profile_id','') is not null and not exists(select 1 from public.measurement_profiles where id=(command->>'measurement_profile_id')::uuid and customer_id=cid) then raise exception 'Measurements must belong to this customer.'; end if;
    method := command->>'method';
    if method not in ('shop','bank','ewallet','card') then raise exception 'Invalid payment method.'; end if;
    -- Online orders are always unpaid. Only staff can record receipt separately.
    if coalesce((command->>'simulate')::boolean,false) then raise exception 'Payment simulation is available in browser demo mode only.'; end if;
    insert into public.orders(id,order_number,customer_id,subtotal,due_date,notes,created_by)
    values(rid,'ORD-'||to_char(now(),'YYYY')||'-'||upper(left(rid::text,8)),cid,price*qty,(command->>'due_date')::date,command->>'notes',actor);
    insert into public.order_items(order_id,design_id,garment_type,selected_size,measurement_profile_id,quantity,unit_price,custom_design,instructions)
    values(rid,did,coalesce(design.name,command->'custom'->>'name'),command->>'size',nullif(command->>'measurement_profile_id','')::uuid,qty::int,price,case when did is null then command->'custom' else null end,command->>'notes');
  when 'order.update' then
    select * into o from public.orders where id=rid;
    if not found then raise exception 'Order not found.'; end if;
    if o.status in ('completed','cancelled') then raise exception 'Closed orders cannot be edited.'; end if;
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
    if command->>'provider' <> 'manual' then raise exception 'Use browser demo mode for simulation.'; end if;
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
    if not coalesce(movement in ('purchase','reserve','release','consume','adjustment_in','adjustment_out','return'),false) then raise exception 'Invalid stock movement.'; end if;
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
  when 'profile.role' then
    if actor_role<>'owner' or rid=actor then raise exception 'Only an owner can change another user role.'; end if;
    select role into existing_role from public.profiles where id=rid;
    if not found then raise exception 'User not found.'; end if;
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

-- Customer artwork uploads are scoped to the uploader's folder.
drop policy if exists "customers upload artwork" on storage.objects;
create policy "customers upload artwork" on storage.objects for insert to authenticated
with check(bucket_id='design-assets' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "published garment models read" on storage.objects;
create policy "published garment models read" on storage.objects for select to authenticated
using(bucket_id='garment-models' and exists(select 1 from public.designs where is_published and model_asset_path=name));
commit;
