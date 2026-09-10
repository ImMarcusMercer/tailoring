-- Apply to an existing database; new databases receive this via schema.sql.
begin;
revoke update on public.profiles from authenticated;
grant update (display_name, phone) on public.profiles to authenticated;
alter view public.inventory_balances set (security_invoker = true);
commit;
