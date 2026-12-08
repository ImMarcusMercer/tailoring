import { normalizeStudioRaster } from "@/lib/studio-raster";
import { boundedBody, sameOrigin, studioAccess, studioWriter } from "@/lib/studio-server";
export const runtime = "nodejs";
let active = 0;
export async function POST(request: Request) {
    const current = await studioAccess();
    if (!current)
        return Response.json({ error: "Sign in required." }, { status: 401 });
    if (!sameOrigin(request))
        return Response.json({ error: "Origin denied." }, { status: 403 });
    if (active >= 2)
        return Response.json({ error: "Image processing busy. Retry shortly." }, { status: 429 });
    const writer = studioWriter();
    if (!writer)
        return Response.json({ error: "Private studio uploads require the server-only Supabase writer key." }, { status: 503 });
    active++;
    try {
        const { count,error:quotaError } = await current.sb.from("studio_assets").select("id", { count: "exact", head: true }).eq("owner_id", current.id).gte("created_at", new Date(Date.now() - 600000).toISOString());
        if(quotaError)return Response.json({error:'Upload quota could not be verified. Please retry.'},{status:503});
        if ((count || 0) >= 60)
            return Response.json({ error: "Upload limit reached. Retry in ten minutes." }, { status: 429 });
        const data = await boundedBody(request, 8388608);
        const normalized = await normalizeStudioRaster(data);
        const id = crypto.randomUUID(), path = `${current.id}/${id}.png`, kind = new URL(request.url).searchParams.get("kind") === "atlas" ? "atlas" : "source";
        const { error } = await writer.storage.from("studio-private").upload(path, normalized.data, { contentType: "image/png", upsert: false });
        if (error)
            throw new Error("Private upload failed. Check the studio migration.");
        const { error: insertError } = await writer.from("studio_assets").insert({ id, owner_id: current.id, path, kind, mime: "image/png", bytes: normalized.data.length, width: normalized.info.width, height: normalized.info.height });
        if (insertError){
            await writer.storage.from('studio-private').remove([path]);
            throw new Error("Asset metadata could not be saved. Retry upload.");
        }
        return Response.json({ id, url: `/api/studio/assets/${id}`, width: normalized.info.width, height: normalized.info.height });
    }
    catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : "Invalid image." }, { status: 400 });
    }
    finally {
        active--;
    }
}
