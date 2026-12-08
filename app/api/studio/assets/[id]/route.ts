import { NextResponse } from "next/server";
import { studioAccess } from "@/lib/studio-server";
import {createClient} from '@/lib/supabase/server';
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const current = await studioAccess();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const client=current?.sb||await createClient();
  if(!client)return new Response('Not found',{status:404});
  const { data } = current?await client.from("studio_assets").select("path").eq("id", id).single():await client.rpc('guest_studio_asset',{asset:id});
  if (!data) return new Response("Not found", { status: 404 });
  const { data: asset, error } = await client.storage.from("studio-private").createSignedUrl(data.path, 120);
  if (error || !asset?.signedUrl) return new Response("Not found", { status: 404 });
  const response = NextResponse.redirect(asset.signedUrl, 307);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}
