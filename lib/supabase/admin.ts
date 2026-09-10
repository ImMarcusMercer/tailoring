import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getSupabaseUrl } from "./config";

/** Server-only elevated client used solely for owner invitation/user provisioning. */
export function createAdminClient() {
  const url = getSupabaseUrl();
  const elevatedKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !elevatedKey) return null;
  return createSupabaseClient(url, elevatedKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
