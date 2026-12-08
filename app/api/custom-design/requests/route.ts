import {designRequestSchema as requestSchema,sameBrief,type DesignBrief} from '@/lib/design-request';
import {boundedBody,sameOrigin} from '@/lib/studio-server';
import { isDemoMode } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export const runtime = "nodejs";

const roles: Role[] = ["owner", "admin", "staff", "designer", "customer"];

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
  if(!sameOrigin(request))return errorResponse('Origin denied.',403);
  let body: unknown;
  try { body = JSON.parse((await boundedBody(request,16384)).toString()); } catch { return errorResponse("Send a valid JSON request within the upload limit.", 400); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message || "Complete the design request first.", 400);
  if (!current.supabase) return errorResponse('Local demo requests must be saved in this browser. No database request was created.',503);

  const id=parsed.data.id||crypto.randomUUID();
  const existing=await current.supabase.from('custom_design_requests').select('*').eq('id',id).eq('requester_id',current.userId).maybeSingle();
  if(existing.error)return errorResponse('We could not verify this request. Please retry.',502);
  if(existing.data)return sameBrief(existing.data as DesignBrief,parsed.data)?Response.json({request:existing.data}):errorResponse('Request ID already used for a different brief. Reload saved requests before submitting again.',409);

  const { data, error } = await current.supabase
    .from("custom_design_requests")
    .insert({ ...parsed.data,id,requester_id: current.userId })
    .select("id, name, category, description, colors, fabric, details, status, created_at")
    .single();
  if(error?.code==='23505'){
    const saved=await current.supabase.from('custom_design_requests').select('*').eq('id',id).eq('requester_id',current.userId).maybeSingle();
    if(saved.data && sameBrief(saved.data as DesignBrief,parsed.data))return Response.json({request:saved.data});
    return errorResponse('Request ID already used. Reload saved requests before submitting again.',409);
  }
  if (error) return errorResponse("We could not save the design request. Check the request migration and retry.", 502);
  return Response.json({ request: data }, { status: 201 });
}
