-- Recommended for any non-demo deployment.
update public.app_settings
set demo_payments_enabled = false, updated_at = now()
where id = 'default';
