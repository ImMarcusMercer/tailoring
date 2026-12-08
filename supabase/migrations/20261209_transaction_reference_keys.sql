-- Canonical receipt keys prevent whitespace/full-width formatting from bypassing
-- the duplicate check. Existing receipt text stays unchanged for audit purposes.
begin;
create or replace function private.payment_reference_key(value text) returns text
 language sql immutable set search_path='' as $$
 select lower(regexp_replace(normalize(coalesce(value,''),NFKC),'[[:space:]]','','g'));
$$;
revoke all on function private.payment_reference_key(text) from public,anon,authenticated;
do $migration$
declare definition text; updated text;
begin
 select pg_get_functiondef('private.guard_transaction(jsonb,uuid,public.user_role,uuid)'::regprocedure) into definition;
 if position('private.payment_reference_key' in definition)>0 then return; end if;
 updated:=replace(definition,'lower(trim(p.reference))=lower(trim(command->>''reference''))','private.payment_reference_key(p.reference)=private.payment_reference_key(command->>''reference'')');
 if updated=definition then raise exception 'Apply transaction flow hardening before receipt reference keys'; end if;
 updated:=replace(updated,'trim(coalesce(command->>''reference'',''''))','private.payment_reference_key(command->>''reference'')');
 execute updated;
end $migration$;
commit;
