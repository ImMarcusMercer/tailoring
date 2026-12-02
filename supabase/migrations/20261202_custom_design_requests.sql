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
