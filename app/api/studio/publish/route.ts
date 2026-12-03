import { z } from "zod";
import { boundedBody, sameOrigin, studioAccess } from "@/lib/studio-server";
export async function POST(request: Request) { const current = await studioAccess(); if (!current)
    return Response.json({ error: "Sign in required." }, { status: 401 }); if (!sameOrigin(request) || !["owner", "admin"].includes(current.role) || current.aal !== "aal2")
    return Response.json({ error: "Administrator MFA required." }, { status: 403 }); try {
    const input = z.object({ id: z.string().uuid(), revision: z.number().int(), price: z.number().positive().max(10000000), fabric: z.string().min(2).max(120), description: z.string().min(10).max(2000),variantAtlases:z.record(z.string(),z.string().regex(/^\/api\/studio\/assets\/[a-f0-9-]{36}$/i)) }).parse(JSON.parse((await boundedBody(request, 8192)).toString()));
    const prepared=await current.sb.rpc('studio_variant_atlases',{draft:input.id,expected_revision:input.revision,outputs:input.variantAtlases});
    if(prepared.error)throw new Error(prepared.error.message);
    const { data, error } = await current.sb.rpc("studio_publish", { draft: input.id, expected_revision: input.revision, price: input.price, fabric_name: input.fabric, description_text: input.description });
    if (error)
        throw new Error(error.message);
    return Response.json({ designId: data });
}
catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Cannot publish." }, { status: 400 });
} }
