// Read only published artwork for the requested local validation. Never log keys
// or signed URLs, and never mutate records or storage objects.
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
nextEnv.loadEnvConfig(process.cwd());
const folder=path.resolve("artifacts/garment-quality/fixtures");
await mkdir(folder,{recursive:true});
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url||!key) throw new Error("Published-artwork fixture unavailable: server credentials are not configured.");
const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
const {data,error,status}=await sb.from("designs").select("id,name,front_asset_path,back_asset_path").eq("is_published",true).not("front_asset_path","is",null).limit(5);
if(error) throw new Error(`Published-artwork lookup failed (HTTP ${status}; code ${error.code||"unavailable"}).`);
const design=data.find(item=>item.back_asset_path)||data[0];
if(!design) throw new Error("No published design artwork is available.");
for(const side of ["front","back"]){
  const reference=design[`${side}_asset_path`]||design.front_asset_path;
  let bucket="design-assets",objectPath=reference;
  if(reference.startsWith("asset://")){
    const parts=reference.slice(8).split("/");bucket=parts.shift();objectPath=parts.join("/");
  }
  if(!["design-assets","custom-artwork"].includes(bucket)||objectPath.includes("..")||objectPath.includes("://")) throw new Error("Fixture is not a supported protected artwork reference.");
  const {data:blob,error}=await sb.storage.from(bucket).download(objectPath);
  if(error)throw new Error(`Could not read published ${side} artwork.`);
  await writeFile(path.join(folder,`customer-${side}.png`),Buffer.from(await blob.arrayBuffer()));
}
await writeFile(path.join(folder,"customer-source.json"),JSON.stringify({design_id:design.id,name:design.name,scope:"Published design artwork; local QA only; no database mutations"},null,2));
console.log("Published front/back artwork staged for local QA.");
