import {requireSection} from '@/lib/authz';
import DesignStudio from '@/components/DesignStudio';
import {designStudioEnabled} from '@/lib/studio-flags';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  await requireSection('designs');
  const params=await searchParams;
  return designStudioEnabled?<DesignStudio openDraftId={typeof params.draft==='string'?params.draft:undefined} importId={typeof params.import==='string'?params.import:undefined}/>:<p>Design Studio is temporarily unavailable. Existing catalog and orders remain available.</p>;
}
