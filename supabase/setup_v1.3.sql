-- Tailoring Shop v1.1
-- Run in Supabase SQL Editor.

create extension if not exists "pgcrypto";

do $$ begin
  create type public.user_role as enum ('owner','admin','staff','customer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_status as enum ('confirmed','payment_received','measurements_confirmed','cutting','sewing','fitting','finishing','ready','completed','cancelled');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  role public.user_role not null default 'customer',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  phone text,
  email text,
  address text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.measurement_profiles (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  name text not null,
  garment_type text not null,
  measurements jsonb not null default '{}'::jsonb,
  notes text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.designs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null,
  description text,
  base_price numeric(12,2) not null default 0,
  fabric text,
  front_asset_path text,
  back_asset_path text,
  model_asset_path text,
  orientation jsonb not null default '{"front":0,"back":180}'::jsonb,
  available_sizes text[] not null default array['XS','S','M','L','XL','XXL'],
  is_published boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.custom_design_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (char_length(category) between 2 and 80),
  description text not null check (char_length(description) between 5 and 1200),
  colors text not null default '',
  fabric text not null default '',
  details text not null default '',
  status text not null default 'submitted' check (status in ('submitted','generating','artwork_review','artwork_approved','model_review','approved','rejected')),
  generated_image_path text,
  generated_prompt text,
  generation_provider text,
  generation_model text,
  model_asset_path text,
  rejection_reason text,
  artwork_reviewed_by uuid references public.profiles(id) on delete set null,
  artwork_reviewed_at timestamptz,
  model_reviewed_by uuid references public.profiles(id) on delete set null,
  model_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.design_reviews (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  author_id uuid references public.profiles(id) on delete set null,
  rating int not null check (rating between 1 and 5),
  comment text not null check (char_length(comment) <= 1200),
  is_visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists ux_design_review_author on public.design_reviews(design_id, author_id) where author_id is not null;

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_person text,
  phone text,
  email text,
  lead_time_days int,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  sku text unique not null,
  name text not null,
  category text not null,
  unit text not null,
  reorder_level numeric(12,3) not null default 0,
  default_cost numeric(12,2) not null default 0,
  supplier_id uuid references public.suppliers(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null,
  customer_id uuid not null references public.customers(id),
  status public.order_status not null default 'confirmed',
  order_date timestamptz not null default now(),
  due_date date,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) generated always as (greatest(subtotal - discount, 0)) stored,
  assigned_to uuid references public.profiles(id),
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  design_id uuid references public.designs(id) on delete set null,
  garment_type text not null,
  selected_size text check (selected_size in ('XS','S','M','L','XL','XXL')),
  measurement_profile_id uuid references public.measurement_profiles(id) on delete set null,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0,
  custom_design jsonb,
  jersey_details jsonb,
  instructions text
);

create table if not exists public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  note text,
  changed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_transactions (
  id bigint generated always as identity primary key,
  inventory_item_id uuid not null references public.inventory_items(id),
  transaction_type text not null check (transaction_type in ('opening','purchase','reserve','release','consume','adjustment_in','adjustment_out','return')),
  quantity numeric(12,3) not null check (quantity > 0),
  unit_cost numeric(12,2),
  order_id uuid references public.orders(id) on delete set null,
  reference text,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace view public.inventory_balances with (security_invoker = true) as
select i.id, i.sku, i.name, i.unit, i.reorder_level,
  coalesce(sum(case when t.transaction_type in ('opening','purchase','adjustment_in','return') then t.quantity when t.transaction_type in ('consume','adjustment_out') then -t.quantity else 0 end),0) as on_hand,
  coalesce(sum(case when t.transaction_type='reserve' then t.quantity when t.transaction_type='release' then -t.quantity when t.transaction_type='consume' then -t.quantity else 0 end),0) as reserved
from public.inventory_items i
left join public.inventory_transactions t on t.inventory_item_id=i.id
group by i.id;

create table if not exists public.fittings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled','no_show')),
  notes text,
  adjustment_notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  method text not null,
  reference text,
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded','deposit')),
  provider text not null default 'demo',
  metadata jsonb not null default '{}'::jsonb,
  received_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_table text not null,
  entity_id text,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_role() returns public.user_role
language sql stable security definer set search_path=public as $$
  select coalesce((select role from public.profiles where id=auth.uid()), 'customer'::public.user_role);
$$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles (id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)), 'customer')
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.log_audit() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.audit_logs(actor_id, action, entity_table, entity_id, old_data, new_data)
  values(auth.uid(), TG_OP, TG_TABLE_NAME,
    coalesce((case when TG_OP='DELETE' then old.id::text else new.id::text end), null),
    case when TG_OP in ('UPDATE','DELETE') then to_jsonb(old) else null end,
    case when TG_OP in ('INSERT','UPDATE') then to_jsonb(new) else null end);
  return coalesce(new,old);
end; $$;

-- Attach audit logging to major mutable tables.
do $$ declare t text; begin
  foreach t in array array['customers','measurement_profiles','designs','design_reviews','suppliers','inventory_items','orders','order_items','inventory_transactions','fittings','payments'] loop
    execute format('drop trigger if exists audit_%I on public.%I', t, t);
    execute format('create trigger audit_%I after insert or update or delete on public.%I for each row execute function public.log_audit()', t, t);
  end loop;
end $$;

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.measurement_profiles enable row level security;
alter table public.designs enable row level security;
alter table public.design_reviews enable row level security;
alter table public.suppliers enable row level security;
alter table public.inventory_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.fittings enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles
create policy "profiles read own or staff" on public.profiles for select to authenticated using (id=auth.uid() or public.current_role() in ('owner','admin','staff'));
create policy "profiles update own" on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());

-- Row ownership must not allow customers to grant themselves a privileged role.
revoke update on public.profiles from authenticated;
grant update (display_name, phone) on public.profiles to authenticated;

-- Published designs and reviews are readable to authenticated users.
create policy "designs read" on public.designs for select to authenticated using (is_published or public.current_role() in ('owner','admin','staff'));
create policy "designs manage" on public.designs for all to authenticated using (public.current_role() in ('owner','admin')) with check (public.current_role() in ('owner','admin'));
create policy "reviews read" on public.design_reviews for select to authenticated using (is_visible or public.current_role() in ('owner','admin'));
create policy "reviews create own" on public.design_reviews for insert to authenticated with check (author_id=auth.uid());
create policy "reviews update own" on public.design_reviews for update to authenticated using (author_id=auth.uid() or public.current_role() in ('owner','admin'));

-- Operational data: staff+ can manage. Customers can read rows linked to their customer record.
create policy "customers staff manage" on public.customers for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "customers own read" on public.customers for select to authenticated using (auth_user_id=auth.uid());
create policy "measurements staff manage" on public.measurement_profiles for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "measurements own read" on public.measurement_profiles for select to authenticated using (exists(select 1 from public.customers c where c.id=customer_id and c.auth_user_id=auth.uid()));
create policy "orders staff manage" on public.orders for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "orders own read" on public.orders for select to authenticated using (exists(select 1 from public.customers c where c.id=customer_id and c.auth_user_id=auth.uid()));
create policy "order items staff manage" on public.order_items for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "order items own read" on public.order_items for select to authenticated using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=auth.uid()));
create policy "history staff manage" on public.order_status_history for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "history own read" on public.order_status_history for select to authenticated using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=auth.uid()));
create policy "fittings staff manage" on public.fittings for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "fittings own read" on public.fittings for select to authenticated using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=auth.uid()));
create policy "payments staff manage" on public.payments for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "payments own read" on public.payments for select to authenticated using (exists(select 1 from public.orders o join public.customers c on c.id=o.customer_id where o.id=order_id and c.auth_user_id=auth.uid()));

create policy "inventory read staff" on public.inventory_items for select to authenticated using (public.current_role() in ('owner','admin','staff'));
create policy "inventory manage admin" on public.inventory_items for all to authenticated using (public.current_role() in ('owner','admin')) with check (public.current_role() in ('owner','admin'));
create policy "stock transactions staff" on public.inventory_transactions for all to authenticated using (public.current_role() in ('owner','admin','staff')) with check (public.current_role() in ('owner','admin','staff'));
create policy "suppliers staff read" on public.suppliers for select to authenticated using (public.current_role() in ('owner','admin','staff'));
create policy "suppliers admin manage" on public.suppliers for all to authenticated using (public.current_role() in ('owner','admin')) with check (public.current_role() in ('owner','admin'));
create policy "audit admin read" on public.audit_logs for select to authenticated using (public.current_role() in ('owner','admin'));

-- Storage buckets used by the design administration flow.
insert into storage.buckets (id,name,public) values ('design-assets','design-assets',true) on conflict (id) do nothing;
insert into storage.buckets (id,name,public) values ('garment-models','garment-models',false) on conflict (id) do nothing;

create policy "public design asset read" on storage.objects for select using (bucket_id='design-assets');
create policy "admins manage design assets" on storage.objects for all to authenticated using (bucket_id in ('design-assets','garment-models') and public.current_role() in ('owner','admin')) with check (bucket_id in ('design-assets','garment-models') and public.current_role() in ('owner','admin'));
create policy "staff read garment models" on storage.objects for select to authenticated using (bucket_id='garment-models' and public.current_role() in ('owner','admin','staff'));

-- Automatically append an order status history record when staff changes an order status.
create or replace function public.log_order_status_change() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status then
    insert into public.order_status_history(order_id, from_status, to_status, changed_by)
    values(new.id, old.status, new.status, auth.uid());
  end if;
  return new;
end; $$;

drop trigger if exists order_status_history_trigger on public.orders;
create trigger order_status_history_trigger after update of status on public.orders
for each row execute function public.log_order_status_change();
-- Apply to an existing database; new databases receive this via schema.sql.
begin;
revoke update on public.profiles from authenticated;
grant update (display_name, phone) on public.profiles to authenticated;
alter view public.inventory_balances set (security_invoker = true);
commit;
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
    if jsonb_typeof(command->'jersey_details') <> 'array' or jsonb_array_length(command->'jersey_details') <> qty then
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
    end if;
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
    insert into public.order_items(order_id,design_id,garment_type,selected_size,measurement_profile_id,quantity,unit_price,custom_design,jersey_details,instructions)
    values(rid,did,coalesce(design.name,command->'custom'->>'name'),command->>'size',nullif(command->>'measurement_profile_id','')::uuid,qty::int,price,case when did is null then command->'custom' else null end,command->'jersey_details',command->>'notes');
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
alter table public.custom_design_requests enable row level security;
revoke all on public.custom_design_requests from anon;
revoke insert, update, delete on public.custom_design_requests from authenticated;
grant select, insert on public.custom_design_requests to authenticated;
create policy "custom requests read own or staff" on public.custom_design_requests for select to authenticated
  using (requester_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin','staff'));
create policy "custom requests submit" on public.custom_design_requests for insert to authenticated
  with check (requester_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin','staff'));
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
    if jsonb_typeof(command->'jersey_details') <> 'array' or jsonb_array_length(command->'jersey_details') <> qty then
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
    end if;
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
    insert into public.order_items(order_id,design_id,garment_type,selected_size,measurement_profile_id,quantity,unit_price,custom_design,jersey_details,instructions)
    values(rid,did,coalesce(design.name,command->'custom'->>'name'),command->>'size',nullif(command->>'measurement_profile_id','')::uuid,qty::int,price,case when did is null then command->'custom' else null end,command->'jersey_details',command->>'notes');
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
-- Salapang Tailors v1.3
-- Tightens custom-design permissions while preserving the feature behind a disabled setting.
-- Safe upgrade path for an existing v1.2 database.

begin;

alter table public.app_settings
  add column if not exists customer_custom_designs_enabled boolean not null default false;

-- v1.3 intentionally keeps customer custom-design creation disabled.
update public.app_settings
set customer_custom_designs_enabled = false
where id = 'default';

-- Defense in depth: even if a client crafts an order.create payload manually,
-- a customer/staff account cannot insert custom_design order items while the feature is disabled.
create or replace function private.enforce_custom_design_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role public.user_role;
  feature_enabled boolean := false;
  actor_aal text := coalesce(auth.jwt()->>'aal', 'aal1');
begin
  if new.custom_design is null then
    return new;
  end if;

  select p.role into actor_role
  from public.profiles p
  where p.id = auth.uid();

  if actor_role in ('owner','admin') then
    if actor_aal <> 'aal2' then
      raise exception 'Two-factor verification is required before creating a custom design.';
    end if;
    return new;
  end if;

  select coalesce(s.customer_custom_designs_enabled, false)
  into feature_enabled
  from public.app_settings s
  where s.id = 'default';

  if actor_role = 'customer' and feature_enabled then
    return new;
  end if;

  raise exception 'Custom design requests are currently available through shop administrators only.';
end;
$$;

revoke all on function private.enforce_custom_design_access() from public, anon, authenticated;

drop trigger if exists enforce_custom_design_access_trigger on public.order_items;
create trigger enforce_custom_design_access_trigger
before insert or update of custom_design on public.order_items
for each row
execute function private.enforce_custom_design_access();

-- Replace the permissive v1.2 customer upload rule. Existing customer artwork remains readable
-- to its owner so historical custom orders continue to render.
drop policy if exists "v1.2 customer artwork insert" on storage.objects;
drop policy if exists "v1.3 admin custom artwork insert" on storage.objects;
drop policy if exists "v1.3 admin custom artwork update" on storage.objects;
drop policy if exists "v1.3 admin custom artwork delete" on storage.objects;
drop policy if exists "v1.3 customer custom artwork insert" on storage.objects;

create policy "v1.3 admin custom artwork insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "v1.3 admin custom artwork update"
on storage.objects for update to authenticated
using (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
)
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
);

create policy "v1.3 admin custom artwork delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) in ('owner','admin')
  and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
);

-- Capability is retained for a future release but disabled by app_settings in v1.3.
create policy "v1.3 customer custom artwork insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'custom-artwork'
  and (select private.current_role()) = 'customer'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and coalesce((
    select s.customer_custom_designs_enabled
    from public.app_settings s
    where s.id = 'default'
  ), false)
);

commit;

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
    if jsonb_typeof(command->'jersey_details') <> 'array' or jsonb_array_length(command->'jersey_details') <> qty then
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

-- BEGIN DESIGN STUDIO ADDITIVE INSTALL
-- Semi-automatic custom-design requests and Cloudflare-generated draft metadata.
-- Apply after the existing v1.3 migrations.

begin;

create table if not exists public.custom_design_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (char_length(category) between 2 and 80),
  description text not null check (char_length(description) between 5 and 1200),
  colors text not null default '',
  fabric text not null default '',
  details text not null default '',
  status text not null default 'submitted' check (status in ('submitted','generating','artwork_review','artwork_approved','model_review','approved','rejected')),
  generated_image_path text,
  generated_prompt text,
  generation_provider text,
  generation_model text,
  model_asset_path text,
  rejection_reason text,
  artwork_reviewed_by uuid references public.profiles(id) on delete set null,
  artwork_reviewed_at timestamptz,
  model_reviewed_by uuid references public.profiles(id) on delete set null,
  model_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_custom_design_requests_requester on public.custom_design_requests(requester_id);
create index if not exists idx_custom_design_requests_status on public.custom_design_requests(status);

alter table public.custom_design_requests enable row level security;
revoke all on public.custom_design_requests from anon;
revoke insert, update, delete on public.custom_design_requests from authenticated;
grant select on public.custom_design_requests to authenticated;

drop policy if exists "custom requests read own or staff" on public.custom_design_requests;
create policy "custom requests read own or staff" on public.custom_design_requests
  for select to authenticated
  using (requester_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin','staff'));

drop policy if exists "custom requests submit" on public.custom_design_requests;
create policy "custom requests submit" on public.custom_design_requests
  for insert to authenticated
  with check (requester_id=(select auth.uid()) or (select private.current_role()) in ('owner','admin','staff'));

grant insert on public.custom_design_requests to authenticated;

commit;

-- Additive studio storage. Existing mutation functions and historical rows are untouched.
begin;
create table if not exists public.studio_drafts (
 id uuid primary key, owner_id uuid not null references public.profiles(id), name text not null,
 document jsonb not null, revision integer not null default 1,
 status text not null default 'draft' check(status in ('draft','submitted','approved','rejected','published')),
 atlas_id uuid, review_note text not null default '', published_design_id uuid references public.designs(id),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.studio_assets (
 id uuid primary key, owner_id uuid not null references public.profiles(id), path text unique not null,
 kind text not null check(kind in ('source','atlas')), mime text not null, bytes integer not null check(bytes between 1 and 8388608),
 width integer not null check(width between 1 and 4096), height integer not null check(height between 1 and 4096),
 created_at timestamptz not null default now()
);
alter table public.studio_drafts add column if not exists request_id uuid references public.custom_design_requests(id);
alter table public.studio_drafts add column if not exists variant_atlases jsonb not null default '{}'::jsonb;
create table if not exists public.studio_revisions (
 draft_id uuid not null references public.studio_drafts(id), revision integer not null,
 document jsonb not null, atlas_id uuid, actor_id uuid not null references public.profiles(id), created_at timestamptz not null default now(), primary key(draft_id,revision)
);
alter table public.designs add column if not exists studio_snapshot jsonb;
alter table public.order_items add column if not exists studio_snapshot jsonb;
alter table public.studio_drafts enable row level security;
alter table public.studio_assets enable row level security;
alter table public.studio_revisions enable row level security;
revoke all on public.studio_drafts,public.studio_assets,public.studio_revisions from anon,authenticated;
grant select on public.studio_drafts,public.studio_assets,public.studio_revisions to authenticated;
do $$ begin
 if exists(select 1 from pg_roles where rolname='service_role') then
  grant select,insert on public.studio_assets to service_role;
 end if;
end $$;
-- Only the authenticated, raster-validating server endpoint may write assets.
-- Never grant direct client metadata writes that bypass signature validation.
create index if not exists studio_drafts_owner on public.studio_drafts(owner_id,updated_at desc);
create index if not exists studio_assets_owner on public.studio_assets(owner_id,created_at desc);
drop policy if exists studio_draft_read on public.studio_drafts;
create policy studio_draft_read on public.studio_drafts for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff'));
drop policy if exists studio_asset_read on public.studio_assets;
create policy studio_asset_read on public.studio_assets for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff') or (kind='atlas' and exists(select 1 from public.studio_drafts d join public.designs p on p.id=d.published_design_id where d.atlas_id=studio_assets.id and p.is_published)));
create or replace function private.can_read_studio_atlas(asset uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.designs p where p.is_published and (p.studio_snapshot->>'atlasUrl'='/api/studio/assets/'||asset::text or exists(select 1 from jsonb_each_text(coalesce(p.studio_snapshot->'variantAtlases','{}'::jsonb)) v where v.value='/api/studio/assets/'||asset::text)))
 or exists(select 1 from public.order_items i join public.orders o on o.id=i.order_id join public.customers c on c.id=o.customer_id where c.auth_user_id=auth.uid() and (i.studio_snapshot->>'atlasUrl'='/api/studio/assets/'||asset::text or exists(select 1 from jsonb_each_text(coalesce(i.studio_snapshot->'variantAtlases','{}'::jsonb)) v where v.value='/api/studio/assets/'||asset::text)))
$$;
revoke all on function private.can_read_studio_atlas(uuid) from public,anon;
grant execute on function private.can_read_studio_atlas(uuid) to authenticated;
create or replace function private.can_read_draft_source(asset uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.studio_drafts d cross join lateral jsonb_array_elements(d.document->'sources') s where d.owner_id=auth.uid() and (s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text))
$$;
revoke all on function private.can_read_draft_source(uuid) from public,anon;
grant execute on function private.can_read_draft_source(uuid) to authenticated;
drop policy studio_asset_read on public.studio_assets;
create policy studio_asset_read on public.studio_assets for select to authenticated using(owner_id=auth.uid() or private.current_role() in ('owner','admin','staff') or private.can_read_draft_source(id) or (kind='atlas' and private.can_read_studio_atlas(id)));
drop policy if exists studio_asset_insert on public.studio_assets;
create policy studio_asset_insert on public.studio_assets for insert to authenticated with check(false);
drop policy if exists studio_revision_read on public.studio_revisions;
create policy studio_revision_read on public.studio_revisions for select to authenticated using(exists(select 1 from public.studio_drafts d where d.id=draft_id and (d.owner_id=auth.uid() or private.current_role() in ('owner','admin','staff'))));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('studio-private','studio-private',false,8388608,array['image/png']) on conflict(id) do nothing;
drop policy if exists studio_storage_insert on storage.objects;
create policy studio_storage_insert on storage.objects for insert to authenticated with check(false);
drop policy if exists studio_storage_read on storage.objects;
create policy studio_storage_read on storage.objects for select to authenticated using(bucket_id='studio-private' and exists(select 1 from public.studio_assets a where a.path=name));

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
 if octet_length(editor::text)>1048576 or coalesce(editor->>'version','')<>'1' or coalesce(editor->>'templateVersion','')<>'retail-panels-v2-uv1' or coalesce(editor->>'mode','') not in ('A','B','C') or coalesce(editor->>'category','') not in ('Dress Shirt','Polo','T-Shirt','Jersey','Blazer','Pants','Dress') or coalesce(editor->>'size','') not in ('XS','S','M','L','XL','XXL') or coalesce(editor->>'sex','') not in ('male','female') or coalesce(jsonb_typeof(editor->'sources'),'')<>'array' or coalesce(jsonb_typeof(editor->'layers'),'')<>'array' or jsonb_array_length(editor->'sources')>24 or jsonb_array_length(editor->'layers')>80 then raise exception 'Invalid editor document'; end if;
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
  required_panels:=case editor->>'category' when 'Pants' then array['front','back','waistband'] when 'Dress' then array['front','back','collar'] when 'Dress Shirt' then array['front','back','leftSleeve','rightSleeve','collar','leftCuff','rightCuff'] else array['front','back','leftSleeve','rightSleeve','collar'] end;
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
create or replace function private.pin_studio_order() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ begin
 if new.design_id is not null then select studio_snapshot into new.studio_snapshot from public.designs where id=new.design_id; end if; return new; end $$;
drop trigger if exists studio_order_snapshot on public.order_items;
create trigger studio_order_snapshot before insert on public.order_items for each row execute function private.pin_studio_order();
commit;


-- Studio garment additions
-- Additive garment coverage; unchanged ownership, revision, MFA and source checks.
begin;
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

commit;

-- Dress style extension (also available as a forward migration).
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
