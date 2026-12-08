import {createClient} from '@/lib/supabase/server';
import {isDemoMode} from '@/lib/supabase/config';
import {publicDesign} from '@/lib/public-catalog';
import {seedState} from '@/lib/shop';
export async function GET(){
  const headers={'Cache-Control':'no-store'};
  if(isDemoMode()){
    const state=seedState(),published=new Set(state.designs.filter(d=>d.is_published).map(d=>d.id));
    return Response.json({designs:state.designs.filter(d=>d.is_published).map(publicDesign),reviews:state.design_reviews.filter(r=>r.is_visible&&published.has(r.design_id)).map(({id,design_id,rating,comment})=>({id,design_id,rating,comment}))},{headers});
  }
  const client=await createClient();
  if(!client)return Response.json({error:'The catalog is temporarily unavailable.'},{status:503,headers});
  const {data,error}=await client.rpc('guest_catalog');
  if(error)return Response.json({error:'The catalog is temporarily unavailable. Please try again later.'},{status:503,headers});
  return Response.json(data,{headers});
}
