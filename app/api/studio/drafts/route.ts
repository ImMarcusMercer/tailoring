import { z } from "zod";
import { studioDocumentSchema, incompletePanels } from "@/lib/studio-document";
import { boundedBody, sameOrigin, studioAccess } from "@/lib/studio-server";
const schema = z.object({ id: z.string().uuid(), revision: z.number().int().min(0), document: studioDocumentSchema, atlasId: z.string().uuid(), status: z.enum(["draft", "submitted", "approved", "rejected"]), note: z.string().max(2000).default("") });
export async function GET(request: Request) {
    const current=await studioAccess();
    if(!current)return Response.json({error:'Sign in required.'},{status:401});
    const params=new URL(request.url).searchParams,library=params.get('library')==='1';
    const scope=params.get('scope')||'owned';
    if(library && !['owned','assigned','review'].includes(scope))return Response.json({error:'Invalid library scope.'},{status:400});
    if(scope==='review' && !['admin','owner'].includes(current.role))return Response.json({error:'Administrator access required.'},{status:403});
    const offset=z.coerce.number().int().min(0).max(1000000).safeParse(params.get('offset') || 0);
    if(!offset.success)return Response.json({error:'Invalid page offset.'},{status:400});
    let query=current.sb.from('studio_drafts').select(library?'id,owner_id,revision,name,status,updated_at,assigned_designer_id,assignment_notes,review_note,category:document->>category':'*').order('updated_at',{ascending:false}).limit(100);
    if(library){
      if(scope==='assigned')query=query.eq('assigned_designer_id',current.id);
      else if(scope==='owned')query=query.eq('owner_id',current.id);
      else query=query.in('status',['draft','submitted','approved','rejected']);
      query=query.order('id',{ascending:true}).range(offset.data,offset.data+99);
    }
    const id=params.get('id');if(id)query=query.eq('id',id);
    const {data,error}=await query;
    return error?Response.json({error:'Apply the design studio migration before loading drafts.'},{status:503}):Response.json({drafts:data,nextOffset:library&&data.length===100?offset.data+100:null});
}
export async function POST(request: Request) { const current = await studioAccess(); if (!current)
    return Response.json({ error: "Sign in required." }, { status: 401 }); if (!sameOrigin(request))
    return Response.json({ error: "Origin denied." }, { status: 403 }); try {
    const input = schema.parse(JSON.parse((await boundedBody(request, 1048576)).toString()));
    if (["submitted", "approved"].includes(input.status) && incompletePanels(input.document).length)
        throw new Error("Confirm every missing panel before submitting.");
    const { data, error } = await current.sb.rpc("studio_save", { draft: input.id, expected_revision: input.revision, editor: input.document, atlas: input.atlasId, next_status: input.status, note: input.note });
    if (error)
        return Response.json({ error: error.message, ...(error.message.includes('DESIGN_SLOT_LIMIT')?{code:'DESIGN_SLOT_LIMIT'}:{}) }, { status: error.message.includes("Revision")||error.message.includes('DESIGN_SLOT_LIMIT') ? 409 : 403 });
    return Response.json({ draft: data });
}
catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Invalid draft." }, { status: 400 });
} }
