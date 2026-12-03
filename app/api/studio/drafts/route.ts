import { z } from "zod";
import { studioDocumentSchema, incompletePanels } from "@/lib/studio-document";
import { boundedBody, sameOrigin, studioAccess } from "@/lib/studio-server";
const schema = z.object({ id: z.string().uuid(), revision: z.number().int().min(0), document: studioDocumentSchema, atlasId: z.string().uuid(), status: z.enum(["draft", "submitted", "approved", "rejected"]), note: z.string().max(2000).default("") });
export async function GET(request: Request) { const current = await studioAccess(); if (!current)
    return Response.json({ error: "Sign in required." }, { status: 401 }); const id = new URL(request.url).searchParams.get("id"); let query = current.sb.from("studio_drafts").select("*").order("updated_at", { ascending: false }).limit(100); if (id)
    query = query.eq("id", id); const { data, error } = await query; return error ? Response.json({ error: "Apply the design studio migration before loading drafts." }, { status: 503 }) : Response.json({ drafts: data }); }
export async function POST(request: Request) { const current = await studioAccess(); if (!current)
    return Response.json({ error: "Sign in required." }, { status: 401 }); if (!sameOrigin(request))
    return Response.json({ error: "Origin denied." }, { status: 403 }); try {
    const input = schema.parse(JSON.parse((await boundedBody(request, 1048576)).toString()));
    if (["submitted", "approved"].includes(input.status) && incompletePanels(input.document).length)
        throw new Error("Confirm every missing panel before submitting.");
    const { data, error } = await current.sb.rpc("studio_save", { draft: input.id, expected_revision: input.revision, editor: input.document, atlas: input.atlasId, next_status: input.status, note: input.note });
    if (error)
        return Response.json({ error: error.message }, { status: error.message.includes("Revision") ? 409 : 403 });
    return Response.json({ draft: data });
}
catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid draft." }, { status: 400 });
} }
