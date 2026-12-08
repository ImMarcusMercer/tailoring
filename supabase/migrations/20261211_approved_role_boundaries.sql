-- Approved role boundaries: assigned design work and reviewed staff refunds.
begin;
alter table public.studio_drafts add column if not exists assigned_designer_id uuid references public.profiles(id);
alter table public.studio_drafts add column if not exists assignment_notes text not null default '';
alter table public.studio_drafts add column if not exists assigned_by uuid references public.profiles(id);
alter table public.studio_drafts add column if not exists assigned_at timestamptz;
create index if not exists studio_drafts_assignee on public.studio_drafts(assigned_designer_id,updated_at desc);

-- Keep the conservative customer normalization for operational RLS and mutations.
-- Designer permissions are explicit, assignment-scoped additions, not staff access.
create or replace function private.is_assigned_designer(draft uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.studio_drafts d join public.profiles p on p.id=d.assigned_designer_id
  where d.id=draft and p.id=auth.uid() and p.role::text='designer');
$$;
revoke all on function private.is_assigned_designer(uuid) from public,anon;
grant execute on function private.is_assigned_designer(uuid) to authenticated;

create or replace function private.can_read_assigned_studio_asset(asset uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.studio_drafts d where private.is_assigned_designer(d.id) and
  (d.atlas_id=asset or exists(select 1 from jsonb_array_elements(d.document->'sources') s where
    s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text)
   or exists(select 1 from public.studio_revisions r where r.draft_id=d.id and
    (r.atlas_id=asset or exists(select 1 from jsonb_array_elements(r.document->'sources') s where
     s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text)))));
$$;
revoke all on function private.can_read_assigned_studio_asset(uuid) from public,anon;
grant execute on function private.can_read_assigned_studio_asset(uuid) to authenticated;
create or replace function private.can_read_owned_studio_asset(asset uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.studio_drafts d where d.owner_id=auth.uid() and
  (d.atlas_id=asset or exists(select 1 from jsonb_array_elements(d.document->'sources') s where s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text)
   or exists(select 1 from public.studio_revisions r where r.draft_id=d.id and (r.atlas_id=asset or exists(select 1 from jsonb_array_elements(r.document->'sources') s where s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text)))));
$$;
revoke all on function private.can_read_owned_studio_asset(uuid) from public,anon;
grant execute on function private.can_read_owned_studio_asset(uuid) to authenticated;
drop policy if exists studio_owned_job_asset_read on public.studio_assets;
create policy studio_owned_job_asset_read on public.studio_assets for select to authenticated using(private.can_read_owned_studio_asset(id));
create or replace function private.can_reuse_studio_source(draft uuid,asset uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.studio_drafts d where d.id=draft
  and (d.owner_id=auth.uid() or private.is_assigned_designer(d.id) or (private.current_role() in ('admin','owner') and coalesce(auth.jwt()->>'aal','')='aal2'))
  and (exists(select 1 from jsonb_array_elements(d.document->'sources') s where s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text)
   or exists(select 1 from public.studio_revisions r cross join lateral jsonb_array_elements(r.document->'sources') s where r.draft_id=d.id and (s->>'url'='/api/studio/assets/'||asset::text or s->>'originalUrl'='/api/studio/assets/'||asset::text))));
$$;
revoke all on function private.can_reuse_studio_source(uuid,uuid) from public,anon;
grant execute on function private.can_reuse_studio_source(uuid,uuid) to authenticated;
drop policy if exists studio_assigned_draft_read on public.studio_drafts;
create policy studio_assigned_draft_read on public.studio_drafts for select to authenticated using(private.is_assigned_designer(id));
drop policy if exists studio_assigned_asset_read on public.studio_assets;
create policy studio_assigned_asset_read on public.studio_assets for select to authenticated using(private.can_read_assigned_studio_asset(id));
drop policy if exists studio_assigned_revision_read on public.studio_revisions;
create policy studio_assigned_revision_read on public.studio_revisions for select to authenticated using(private.is_assigned_designer(draft_id));
drop policy if exists studio_assigned_request_read on public.custom_design_requests;
create policy studio_assigned_request_read on public.custom_design_requests for select to authenticated
 using(exists(select 1 from public.studio_drafts d where d.request_id=custom_design_requests.id and private.is_assigned_designer(d.id)));

create or replace function public.studio_assign(draft uuid,designer uuid,specification text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare old_row public.studio_drafts; result public.studio_drafts;
begin
 perform pg_advisory_xact_lock(728314901);
 if auth.uid() is null or not coalesce(private.current_role() in ('admin','owner'),false) or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Administrator MFA required'; end if;
 if length(coalesce(specification,''))>2000 then raise exception 'Assignment notes are too long'; end if;
 select * into old_row from public.studio_drafts where id=draft for update;
 if not found then raise exception 'Draft not found'; end if;
 if old_row.status='published' then raise exception 'Published designs are immutable'; end if;
 if designer is not null and not exists(select 1 from public.profiles where id=designer and role::text='designer') then raise exception 'Choose a designer account'; end if;
 update public.studio_drafts set assigned_designer_id=designer,assignment_notes=coalesce(specification,''),assigned_by=auth.uid(),assigned_at=now() where id=draft returning * into result;
 insert into public.audit_logs(actor_id,action,entity_table,entity_id,old_data,new_data)
 values(auth.uid(),'studio.assign','studio_drafts',draft::text,jsonb_build_object('designer',old_row.assigned_designer_id,'specification',old_row.assignment_notes),jsonb_build_object('designer',designer,'specification',specification));
 return to_jsonb(result);
end $$;
revoke all on function public.studio_assign(uuid,uuid,text) from public,anon;
grant execute on function public.studio_assign(uuid,uuid,text) to authenticated;

do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('public.studio_save(uuid,integer,jsonb,uuid,text,text)'::regprocedure) into definition;
 if position('private.is_assigned_designer(draft)' in definition)=0 then
  updated:=replace(definition,'current_row.owner_id<>actor and not privileged then','current_row.owner_id<>actor and not privileged and not private.is_assigned_designer(draft) then');
  if updated=definition then raise exception 'Unrecognized Studio save function'; end if;
  definition:=updated;
  definition:=replace(definition,'if not privileged and current_row.status in (''submitted'',''approved'') then','if not privileged and current_row.status in (''submitted'',''approved'') and not (private.is_assigned_designer(draft) and next_status in (''draft'',''submitted'')) then');
  definition:=replace(definition,'(privileged and a.owner_id=current_row.owner_id)))','(privileged and a.owner_id=current_row.owner_id) or private.can_reuse_studio_source(draft,asset_uuid)))');
  definition:=replace(definition,'r.requester_id=actor or privileged or role_name=''staff''','r.requester_id=actor or privileged or role_name=''staff'' or (private.is_assigned_designer(draft) and r.id=current_row.request_id)');
  definition:=replace(definition,' insert into public.studio_drafts(id,owner_id,name,document,revision,status,atlas_id,review_note)',
   E' if not privileged then note:=case when next_status in (''draft'',''submitted'') then '''' else coalesce(current_row.review_note,'''') end; end if;\n insert into public.studio_drafts(id,owner_id,name,document,revision,status,atlas_id,review_note)');
  execute definition;
 end if;
end $migration$;

-- Serialize assignment/revocation and role changes with saves and publication.
do $migration$
declare signature text; definition text; extra text;
begin
 foreach signature in array array['public.studio_save(uuid,integer,jsonb,uuid,text,text)','public.studio_variant_atlases(uuid,integer,jsonb)','public.studio_publish(uuid,integer,numeric,text,text)'] loop
  select pg_get_functiondef(signature::regprocedure) into definition;
  if position('-- Approved role authorization lock' in definition)=0 then
   definition:=replace(definition,E'\r\n',E'\n');
   extra:=case when signature like 'public.studio_save(%' then E' role_name:=private.current_role();\n' else '' end;
   definition:=replace(definition,E'begin\n',E'begin\n -- Approved role authorization lock\n perform pg_advisory_xact_lock(728314901);\n'||extra);
   execute definition;
  end if;
 end loop;
end $migration$;

create table if not exists public.refund_requests(
 id uuid primary key,
 order_id uuid not null references public.orders(id),
 requested_by uuid not null references public.profiles(id),
 amount numeric(12,2) not null check(amount>0 and amount<=10000000),
 method text not null check(method in ('shop','bank','ewallet','card')),
 reason text not null check(length(trim(reason)) between 5 and 2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected','recorded')),
 reviewed_by uuid references public.profiles(id),review_note text not null default '',reviewed_at timestamptz,
 payment_id uuid unique references public.payments(id),
 created_at timestamptz not null default now()
);
alter table public.refund_requests enable row level security;
revoke all on public.refund_requests from public,anon,authenticated;
grant select on public.refund_requests to authenticated;
drop policy if exists refund_requests_read on public.refund_requests;
create policy refund_requests_read on public.refund_requests for select to authenticated
 using(private.current_role() in ('admin','owner') or (private.current_role()='staff' and requested_by=auth.uid()));
create index if not exists refund_requests_order_status on public.refund_requests(order_id,status);
drop trigger if exists refund_requests_audit on public.refund_requests;
create trigger refund_requests_audit after insert or update or delete on public.refund_requests for each row execute function public.log_audit();

create or replace function private.refund_command(command jsonb,actor uuid,rid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare role_name public.user_role:=private.current_role(); row public.refund_requests; received numeric; allocated numeric; oid uuid;
begin
 if role_name not in ('owner','admin','staff') then raise exception 'Staff access required'; end if;
 if command->>'type'='refund.request' then
  select * into row from public.refund_requests where id=rid;
  if found then
   if row.requested_by<>actor or row.order_id is distinct from (command->>'order_id')::uuid or row.amount is distinct from (command->>'amount')::numeric or row.method is distinct from command->>'method' or row.reason is distinct from trim(command->>'reason') then raise exception 'Request ID already used for a different refund'; end if;
   return to_jsonb(row);
  end if;
  oid:=(command->>'order_id')::uuid;
  if not exists(select 1 from public.orders where id=oid) then raise exception 'Order not found'; end if;
  if not coalesce((command->>'amount')::numeric between 0.01 and 10000000 and (command->>'amount')::numeric=round((command->>'amount')::numeric,2),false) or not coalesce(command->>'method' in ('shop','bank','ewallet','card'),false) or length(trim(coalesce(command->>'reason',''))) not between 5 and 2000 then raise exception 'Invalid refund request'; end if;
  select coalesce(sum(case when status in ('paid','deposit') then amount when status='refunded' then -amount else 0 end),0) into received from public.payments where order_id=oid;
  select coalesce(sum(amount),0) into allocated from public.refund_requests where order_id=oid and status='approved';
  if (command->>'amount')::numeric>received-allocated then raise exception 'Refund exceeds unallocated received payments'; end if;
  insert into public.refund_requests(id,order_id,requested_by,amount,method,reason) values(rid,oid,actor,(command->>'amount')::numeric,command->>'method',trim(command->>'reason')) returning * into row;
 elsif command->>'type'='refund.review' then
  if role_name not in ('admin','owner') or coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Administrator MFA required'; end if;
  if not coalesce(command->>'decision' in ('approved','rejected'),false) or length(coalesce(command->>'note',''))>2000 then raise exception 'Invalid refund decision'; end if;
  select * into row from public.refund_requests where id=rid for update;
  if not found then raise exception 'Refund request not found'; end if;
  if row.status=command->>'decision' and row.review_note=coalesce(command->>'note','') then return to_jsonb(row); end if;
  if row.status<>'pending' and not (row.status='approved' and command->>'decision'='rejected' and length(trim(coalesce(command->>'note','')))>=5) then raise exception 'Only pending refunds can be reviewed; revoking approval needs a reason'; end if;
  if command->>'decision'='approved' then
   select coalesce(sum(case when status in ('paid','deposit') then amount when status='refunded' then -amount else 0 end),0) into received from public.payments where order_id=row.order_id;
   select coalesce(sum(amount),0) into allocated from public.refund_requests where order_id=row.order_id and status='approved';
   if row.amount>received-allocated then raise exception 'Refund exceeds unallocated received payments'; end if;
  end if;
  update public.refund_requests set status=command->>'decision',reviewed_by=actor,review_note=coalesce(command->>'note',''),reviewed_at=now() where id=rid returning * into row;
 else raise exception 'Invalid refund operation'; end if;
 return to_jsonb(row);
end $$;
revoke all on function private.refund_command(jsonb,uuid,uuid) from public,anon,authenticated;

create or replace function private.check_refund_record(command jsonb,actor uuid) returns void
language plpgsql security definer set search_path='' as $$
declare approval public.refund_requests; role_name public.user_role:=private.current_role(); received numeric; allocated numeric;
begin
 if command->>'status'<>'refunded' then return; end if;
 if role_name in ('admin','owner') and coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Administrator MFA required for refunds'; end if;
 if role_name='staff' and nullif(command->>'refund_request_id','') is null then raise exception 'Administrator approval required before recording a staff refund'; end if;
 if nullif(command->>'refund_request_id','') is not null then
  select * into approval from public.refund_requests where id=(command->>'refund_request_id')::uuid for update;
  if not found or approval.status<>'approved' or approval.reviewed_by is null
   or approval.order_id is distinct from (command->>'order_id')::uuid or approval.amount is distinct from (command->>'amount')::numeric or approval.method is distinct from command->>'method'
   or (role_name='staff' and approval.requested_by<>actor)
  then raise exception 'A matching unused approved refund request is required'; end if;
 else
  select coalesce(sum(case when status in ('paid','deposit') then amount when status='refunded' then -amount else 0 end),0) into received from public.payments where order_id=(command->>'order_id')::uuid;
  select coalesce(sum(amount),0) into allocated from public.refund_requests where order_id=(command->>'order_id')::uuid and status='approved';
  if allocated>0 and (command->>'amount')::numeric>received-allocated then raise exception 'Received money is allocated to approved refunds; record or revoke those approvals first'; end if;
 end if;
end $$;
revoke all on function private.check_refund_record(jsonb,uuid) from public,anon,authenticated;

do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('private.guard_transaction(jsonb,uuid,public.user_role,uuid)'::regprocedure) into definition;
 if position('private.check_refund_record(command,actor)' in definition)=0 then
  updated:=replace(definition,'elsif op=''payment.record'' then',E'elsif op=''payment.record'' then\n  perform private.check_refund_record(command,actor);');
  if updated=definition then raise exception 'Apply transaction hardening first'; end if;
  execute updated;
 end if;
 select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure) into definition;
 if position('private.refund_command(command,actor,rid)' in definition)=0 then
  updated:=replace(definition,'else raise exception ''Unknown operation.'';',E'when ''refund.request'', ''refund.review'' then return private.refund_command(command,actor,rid);\n  else raise exception ''Unknown operation.'';');
  if updated=definition then raise exception 'Unrecognized transactional function'; end if;
  definition:=updated;
  definition:=replace(definition,'values(o.id,amount,method,command->>''reference'',payment_status,''manual'',actor,rid);',E'values(o.id,amount,method,command->>''reference'',payment_status,''manual'',actor,rid);\n    if payment_status=''refunded'' and nullif(command->>''refund_request_id'','''') is not null then update public.refund_requests set status=''recorded'',payment_id=(select id from public.payments where request_id=rid) where id=(command->>''refund_request_id'')::uuid; end if;');
  execute definition;
 end if;
end $migration$;
commit;
