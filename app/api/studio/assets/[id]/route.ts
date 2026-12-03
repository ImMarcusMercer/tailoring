import { NextResponse } from "next/server";
import { studioAccess } from "@/lib/studio-server";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const current = await studioAccess();
  if (!current) return new Response("Not found", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const { data } = await current.sb.from("studio_assets").select("path").eq("id", id).single();
  if (!data) return new Response("Not found", { status: 404 });
  const { data: asset, error } = await current.sb.storage.from("studio-private").createSignedUrl(data.path, 120);
  if (error || !asset?.signedUrl) return new Response("Not found", { status: 404 });
  const response = NextResponse.redirect(asset.signedUrl, 307);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}
