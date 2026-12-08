-- Customer design capacity and simulated memberships. No payment ledger/gateway writes.
begin;
create table if not exists public.studio_demo_memberships(
 user_id uuid primary key references public.profiles(id) on delete cascade,
 plan text not null check(plan in ('ten','unlimited','lifetime')),
 cycle text not null check(cycle in ('monthly','yearly','once')),
 started_at timestamptz not null default now(),expires_at timestamptz,
 is_demo boolean not null default true check(is_demo),
 check((plan='lifetime' and cycle='once' and expires_at is null) or (plan in ('ten','unlimited') and cycle in ('monthly','yearly') and expires_at>started_at))
);
alter table public.studio_demo_memberships enable row level security;
revoke all on public.studio_demo_memberships from public,anon,authenticated;
grant select on public.studio_demo_memberships to authenticated;
create policy studio_demo_membership_read on public.studio_demo_memberships for select to authenticated using(user_id=auth.uid());

create or replace function private.studio_customer_slot_limit(subject uuid) returns integer
language plpgsql stable security definer set search_path='' as $$
declare role_name text; membership public.studio_demo_memberships;
begin
 select role::text into role_name from public.profiles where id=subject;
 if role_name is null then raise exception 'Account profile not found'; end if;
 if role_name<>'customer' then return null; end if;
 select * into membership from public.studio_demo_memberships where user_id=subject and (expires_at is null or expires_at>now());
 if not found then return 4; end if;
 if membership.plan='ten' then return 10; end if;
 return null;
end $$;
revoke all on function private.studio_customer_slot_limit(uuid) from public,anon,authenticated;

create or replace function private.enforce_customer_design_slots() returns trigger
language plpgsql security definer set search_path='' as $$
declare capacity integer;
begin
 perform pg_advisory_xact_lock(728314901);
 if tg_op='UPDATE' and new.owner_id=old.owner_id then return new; end if;
 -- studio_save uses INSERT ... ON CONFLICT even for an existing revision.
 if tg_op='INSERT' and exists(select 1 from public.studio_drafts where id=new.id and owner_id=new.owner_id) then return new; end if;
 capacity:=private.studio_customer_slot_limit(new.owner_id);
 if capacity is not null and (select count(*) from public.studio_drafts where owner_id=new.owner_id)>=capacity then
  raise exception 'DESIGN_SLOT_LIMIT: Design slot limit reached. Upgrade your demo plan to save another design.';
 end if;
 return new;
end $$;
revoke all on function private.enforce_customer_design_slots() from public,anon,authenticated;
create trigger studio_customer_slot_limit before insert or update of owner_id on public.studio_drafts for each row execute function private.enforce_customer_design_slots();

create or replace function public.studio_membership_state() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); role_name text; membership public.studio_demo_memberships; capacity integer; used integer;
begin
 if actor is null then raise exception 'Sign in required'; end if;
 select role::text into role_name from public.profiles where id=actor;
 if role_name is null then raise exception 'Account profile not found'; end if;
 capacity:=private.studio_customer_slot_limit(actor);
 select count(*) into used from public.studio_drafts where owner_id=actor;
 if role_name<>'customer' then return jsonb_build_object('plan','shop','cycle',null,'limit',null,'used',used,'expiresAt',null,'isDemo',false); end if;
 select * into membership from public.studio_demo_memberships where user_id=actor and (expires_at is null or expires_at>now());
 return jsonb_build_object('plan',case when membership.user_id is null then 'free' else membership.plan end,'cycle',membership.cycle,'limit',capacity,'used',used,'expiresAt',membership.expires_at,'isDemo',membership.user_id is not null);
end $$;
revoke all on function public.studio_membership_state() from public,anon;
grant execute on function public.studio_membership_state() to authenticated;

create or replace function public.studio_activate_demo_membership(selected_plan text,selected_cycle text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); previous public.studio_demo_memberships; result public.studio_demo_memberships; role_name text;
begin
 perform pg_advisory_xact_lock(728314901);
 select role::text into role_name from public.profiles where id=actor;
 if actor is null or role_name is distinct from 'customer' then raise exception 'Customer account required'; end if;
 if selected_plan is null or selected_plan not in ('ten','unlimited','lifetime') or selected_cycle is null or
 not ((selected_plan='lifetime' and selected_cycle='once') or (selected_plan in ('ten','unlimited') and selected_cycle in ('monthly','yearly'))) then raise exception 'Invalid demo plan or billing cycle'; end if;
 select * into previous from public.studio_demo_memberships where user_id=actor;
 insert into public.studio_demo_memberships(user_id,plan,cycle,started_at,expires_at,is_demo)
 values(actor,selected_plan,selected_cycle,now(),case selected_cycle when 'monthly' then now()+interval '1 month' when 'yearly' then now()+interval '1 year' else null end,true)
 on conflict(user_id) do update set plan=excluded.plan,cycle=excluded.cycle,started_at=excluded.started_at,expires_at=excluded.expires_at,is_demo=true returning * into result;
 insert into public.audit_logs(actor_id,action,entity_table,entity_id,old_data,new_data) values(actor,'studio.demo_membership.activate','studio_demo_memberships',actor::text,to_jsonb(previous),to_jsonb(result));
 return public.studio_membership_state();
end $$;
revoke all on function public.studio_activate_demo_membership(text,text) from public,anon;
grant execute on function public.studio_activate_demo_membership(text,text) to authenticated;

create or replace function public.studio_reset_demo_membership() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); previous public.studio_demo_memberships; role_name text;
begin
 perform pg_advisory_xact_lock(728314901);
 select role::text into role_name from public.profiles where id=actor;
 if actor is null or role_name is distinct from 'customer' then raise exception 'Customer account required'; end if;
 delete from public.studio_demo_memberships where user_id=actor returning * into previous;
 if found then insert into public.audit_logs(actor_id,action,entity_table,entity_id,old_data,new_data) values(actor,'studio.demo_membership.reset','studio_demo_memberships',actor::text,to_jsonb(previous),jsonb_build_object('plan','free','is_demo',true)); end if;
 return public.studio_membership_state();
end $$;
revoke all on function public.studio_reset_demo_membership() from public,anon;
grant execute on function public.studio_reset_demo_membership() to authenticated;
commit;
