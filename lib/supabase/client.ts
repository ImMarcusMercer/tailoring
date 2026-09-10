import { createBrowserClient } from "@supabase/ssr";
import { getSupabasePublicKey, getSupabaseUrl, isDemoMode } from "./config";

export function createClient() {
  const url = getSupabaseUrl();
  const key = getSupabasePublicKey();
  if (isDemoMode() || !url || !key) return null;
  return createBrowserClient(url, key);
}
