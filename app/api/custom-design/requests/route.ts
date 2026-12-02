import { z } from "zod";
import { isDemoMode } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export const runtime = "nodejs";

const roles: Role[] = ["owner", "admin", "staff", "customer"];
const requestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(5).max(1200),
  colors: z.string().trim().max(300).default(""),
  fabric: z.string().trim().max(120).default(""),
  details: z.string().trim().max(1200).default(""),
});

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

async function access() {
  if (isDemoMode()) return { supabase: null, userId: "demo-owner", role: "owner" as Role };
  const supabase = await createClient();
  if (!supabase) return null;
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : "";
  if (claimsError || !userId) return null;
  const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", userId).single();
  if (error || !profile) return null;
  const role = roles.includes(profile.role as Role) ? profile.role as Role : "customer";
  return { supabase, userId, role };
}

export async function GET() {
  const current = await access();
  if (!current) return errorResponse("Please sign in to view design requests.", 401);
  if (!current.supabase) return Response.json({ requests: [] });
  const query = current.supabase
    .from("custom_design_requests")
    .select("id, name, category, description, colors, fabric, details, status, generated_image_path, model_asset_path, rejection_reason, created_at, updated_at")
    .order("created_at", { ascending: false });
  const { data, error } = await query;
  if (error) return errorResponse("We could not load design requests.", 502);
  return Response.json({ requests: data || [] });
}

export async function POST(request: Request) {
  const current = await access();
  if (!current) return errorResponse("Please sign in before submitting a design request.", 401);
  let body: unknown;
  try { body = await request.json(); } catch { return errorResponse("Send a valid JSON request.", 400); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message || "Complete the design request first.", 400);
  if (!current.supabase) return Response.json({ request: { ...parsed.data, status: "submitted" } }, { status: 201 });

  const { data, error } = await current.supabase
    .from("custom_design_requests")
    .insert({ requester_id: current.userId, ...parsed.data })
    .select("id, name, category, description, colors, fabric, details, status, created_at")
    .single();
  if (error) return errorResponse("We could not save the design request. Apply the custom-design request migration first.", 502);
  return Response.json({ request: data }, { status: 201 });
}
