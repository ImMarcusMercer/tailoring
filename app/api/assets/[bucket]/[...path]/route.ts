import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const allowedBuckets = new Set(["design-assets", "custom-artwork", "garment-models"]);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ bucket: string; path: string[] }> },
) {
  const { bucket, path } = await params;
  if (!allowedBuckets.has(bucket) || !path?.length)
    return new NextResponse("Not found", { status: 404 });

  const objectPath = path.join("/");
  if (objectPath.includes("..") || objectPath.startsWith("/"))
    return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  if (!supabase) return new NextResponse("Not found", { status: 404 });
  const { data: claimsData } = await supabase.auth.getClaims();
  const guest=!claimsData?.claims?.sub;
  if(guest){
    const {data:visible,error}=await supabase.rpc('catalog_asset_visible',{bucket,object_path:objectPath});
    if(error||visible!==true)return new NextResponse('Not found',{status:404});
  }

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(objectPath, guest?120:300);
  if (error || !data?.signedUrl) return new NextResponse("Not found", { status: 404 });

  const response = NextResponse.redirect(data.signedUrl, 307);
  response.headers.set("Cache-Control", guest?"private, no-store":"private, max-age=240");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}
