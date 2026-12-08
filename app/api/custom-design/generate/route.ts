import { z } from "zod";
import {cloudflareImageInput,readCloudflareImage} from "@/lib/cloudflare-image";
import { compileCustomDesignPrompt, customDesignGenerationSchema, customDesignNegativePrompt } from "@/lib/custom-design-prompt";
import { isDemoMode } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";
import {boundedBody,sameOrigin} from '@/lib/studio-server';

export const runtime = "nodejs";

const requestSchema = customDesignGenerationSchema.extend({
  seed: z.number().int().min(1).max(9999999999).optional(),
});

const allowedRoles: Role[] = ["owner", "admin", "staff", "designer"];

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

async function getStaffAccess() {
  if (isDemoMode()) return true;
  const supabase = await createClient();
  if (!supabase) return false;
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = typeof claimsData?.claims?.sub === "string" ? claimsData.claims.sub : "";
  if (claimsError || !userId) return false;
  const { data: profile, error } = await supabase.from("profiles").select("role").eq("id", userId).single();
  return !error && allowedRoles.includes(profile?.role as Role);
}

function modelPath(model: string) {
  return model.split("/").map((part) => encodeURIComponent(part)).join("/");
}

export async function POST(request: Request) {
  if (!(await getStaffAccess())) return errorResponse("Designer, staff, admin or owner access is required to generate artwork.", 403);
  if(!sameOrigin(request))return errorResponse('Origin denied.',403);

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const model = process.env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/black-forest-labs/flux-1-schnell";
  if (!accountId || !apiToken) return errorResponse("Cloudflare Workers AI is not configured on the server.", 503);

  let raw: unknown;
  try {
    raw = JSON.parse((await boundedBody(request,16384)).toString());
  } catch {
    return errorResponse("Send a valid JSON request.", 400);
  }
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message || "Complete the design request first.", 400);

  const prompt = compileCustomDesignPrompt(parsed.data);
  let input;
  try{input=cloudflareImageInput(model,prompt,parsed.data.outputMode==='fabric-pattern'?`${customDesignNegativePrompt}, garment, clothing mockup, sewing pattern, fabric folds, perspective, baked lighting, shadows`:customDesignNegativePrompt,parsed.data.seed);}
  catch(error){return errorResponse(error instanceof Error?error.message:'Invalid generation request.',400);}
  let response:Response;
  try{response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelPath(model)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
    signal:AbortSignal.timeout(60000),
  });}catch{return errorResponse('The image service timed out or could not be reached. Please retry.',502);}

  if (!response.ok) {
    if (response.status === 429) return errorResponse("Cloudflare Workers AI is busy. Try again shortly.", 429);
    return errorResponse("Cloudflare Workers AI could not generate the design draft.", 502);
  }

  const image = await readCloudflareImage(response);
  if (!image) return errorResponse("Cloudflare returned no image. Try a more specific design request.", 502);
  return Response.json({ image, prompt, model, outputMode: parsed.data.outputMode });
}
