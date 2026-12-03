import { createClient } from "./supabase/server";
import { isDemoMode } from "./supabase/config";
import { getSupabaseUrl } from "./supabase/config";
import { createClient as createServiceClient } from "@supabase/supabase-js";
export function studioWriter() { const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY, url = getSupabaseUrl(); return secret && url ? createServiceClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }) : null; }
export async function studioAccess() { if (isDemoMode())
    return null; const sb = await createClient(); if (!sb)
    return null; const { data, error } = await sb.auth.getClaims(); const id = data?.claims?.sub; if (error || typeof id !== "string")
    return null; const { data: profile } = await sb.from("profiles").select("role").eq("id", id).single(); return { sb, id, role: profile?.role || "customer", aal: data?.claims?.aal }; }
export async function boundedBody(request: Request, limit: number) { const length = Number(request.headers.get("content-length") || 0); if (length > limit)
    throw new Error("Request exceeds upload limit."); const reader = request.body?.getReader(); if (!reader)
    throw new Error("Empty request."); const chunks: Uint8Array[] = []; let size = 0; while (true) {
    const { value, done } = await reader.read();
    if (done)
        break;
    size += value.length;
    if (size > limit) {
        await reader.cancel();
        throw new Error("Request exceeds upload limit.");
    }
    chunks.push(value);
} return Buffer.concat(chunks); }
export function sameOrigin(request: Request) { const origin = request.headers.get("origin"); return !origin || origin === new URL(request.url).origin; }
