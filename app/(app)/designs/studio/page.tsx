import {requireSection} from "@/lib/authz";
import StudioHome from "@/components/StudioHome";
import {redirect} from 'next/navigation';
import {designStudioEnabled} from "@/lib/studio-flags";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  await requireSection('designs');
  const params=await searchParams;
  const query=new URLSearchParams();
  for(const key of ['design','draft','new','recovery'])if(typeof params[key]==='string')query.set(key,params[key]);
  if(designStudioEnabled&&query.size)redirect(`/designs/studio/editor?${query}`);
  return designStudioEnabled?<StudioHome/>:<p>Design Studio is temporarily unavailable. Existing catalog and orders remain available.</p>;
}
