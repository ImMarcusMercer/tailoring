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
alter table public.custom_design_requests enable row level security;
revoke all on public.custom_design_requests from anon;
revoke insert, update, delete on public.custom_design_requests from authenticated;
grant select, insert on public.custom_design_requests to authenticated;
create policy "custom requests read own or staff" on public.custom_design_requests for select to authenticated
  using (requester_id=auth.uid() or public.current_role() in ('owner','admin','staff'));
create policy "custom requests submit" on public.custom_design_requests for insert to authenticated
  with check (requester_id=auth.uid() or public.current_role() in ('owner','admin','staff'));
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
