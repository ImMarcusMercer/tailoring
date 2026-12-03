import { z } from "zod";
import { compileCustomDesignPrompt, customDesignGenerationSchema, customDesignNegativePrompt } from "@/lib/custom-design-prompt";
import { isDemoMode } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

export const runtime = "nodejs";

const requestSchema = customDesignGenerationSchema.extend({
  seed: z.number().int().min(1).max(9999999999).optional(),
});

const allowedRoles: Role[] = ["owner", "admin", "staff"];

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

async function readGeneratedImage(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("image/")) {
    const bytes = Buffer.from(await response.arrayBuffer());
    return `data:${contentType.split(";", 1)[0]};base64,${bytes.toString("base64")}`;
  }

  const payload = (await response.json()) as { result?: unknown };
  if (typeof payload.result === "string" && payload.result.length > 0) {
    return payload.result.startsWith("data:") ? payload.result : `data:image/png;base64,${payload.result}`;
  }
  return "";
}

export async function POST(request: Request) {
  if (!(await getStaffAccess())) return errorResponse("Only staff, admin, or owner accounts can generate design drafts.", 403);

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  const model = process.env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/black-forest-labs/flux-1-schnell";
  if (!accountId || !apiToken) return errorResponse("Cloudflare Workers AI is not configured on the server.", 503);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return errorResponse("Send a valid JSON request.", 400);
  }
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return errorResponse(parsed.error.issues[0]?.message || "Complete the design request first.", 400);

  const prompt = compileCustomDesignPrompt(parsed.data);
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelPath(model)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt,
      negative_prompt: parsed.data.outputMode === "fabric-pattern"
        ? `${customDesignNegativePrompt}, garment, clothing mockup, sewing pattern, fabric folds, perspective, baked lighting, shadows`
        : customDesignNegativePrompt,
      width: 1024,
      height: 1024,
      num_steps: 8,
      guidance: 7,
      ...(parsed.data.seed ? { seed: parsed.data.seed } : {}),
    }),
  });

  if (!response.ok) {
    if (response.status === 429) return errorResponse("Cloudflare Workers AI is busy. Try again shortly.", 429);
    return errorResponse("Cloudflare Workers AI could not generate the design draft.", 502);
  }

  const image = await readGeneratedImage(response);
  if (!image) return errorResponse("Cloudflare returned no image. Try a more specific design request.", 502);
  return Response.json({ image, prompt, model, outputMode: parsed.data.outputMode });
}
