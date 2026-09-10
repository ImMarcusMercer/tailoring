-- DEMO ONLY: enables simulated digital payments in connected Supabase mode.
-- These records never charge money. Do not enable this in a real-money deployment.
update public.app_settings
set demo_payments_enabled = true, updated_at = now()
where id = 'default';
