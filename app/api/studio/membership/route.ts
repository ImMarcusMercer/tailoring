import {z} from 'zod';
import {boundedBody,sameOrigin,studioAccess} from '@/lib/studio-server';
import {paidStudioPlans,studioPrice} from '@/lib/studio-membership';
const input=z.discriminatedUnion('action',[
 z.object({action:z.literal('activate'),plan:z.enum(paidStudioPlans),cycle:z.enum(['monthly','yearly','once'])}).strict(),
 z.object({action:z.literal('reset')}).strict(),
]);
const headers={'Cache-Control':'private, no-store'};
export async function GET(){
 const current=await studioAccess();if(!current)return Response.json({error:'Sign in required.'},{status:401,headers});
 const {data,error}=await current.sb.rpc('studio_membership_state');
 if(error)return Response.json({error:'Design slots are unavailable. Apply the customer design memberships migration before saving new customer designs.'},{status:503,headers});
 return Response.json({membership:data},{headers});
}
export async function POST(request:Request){
 const current=await studioAccess();if(!current)return Response.json({error:'Sign in required.'},{status:401,headers});
 if(!sameOrigin(request))return Response.json({error:'Origin denied.'},{status:403,headers});
 if(current.role!=='customer')return Response.json({error:'Customer account required.'},{status:403,headers});
 try{
  const body=input.parse(JSON.parse((await boundedBody(request,4096)).toString()));
  if(body.action==='activate')studioPrice(body.plan,body.cycle);
  const {data,error}=body.action==='reset'?await current.sb.rpc('studio_reset_demo_membership'):await current.sb.rpc('studio_activate_demo_membership',{selected_plan:body.plan,selected_cycle:body.cycle});
  if(error)return Response.json({error:error.message},{status:403,headers});
  return Response.json({membership:data,message:'Demo membership updated. No payment was processed.'},{headers});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'Invalid demo membership.'},{status:400,headers});}
}
