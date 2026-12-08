import {z} from 'zod';
import {boundedBody,sameOrigin,studioAccess} from '@/lib/studio-server';
export async function POST(request:Request){
 const current=await studioAccess();if(!current)return Response.json({error:'Sign in required.'},{status:401});
 if(!sameOrigin(request)||!['admin','owner'].includes(current.role)||current.aal!=='aal2')return Response.json({error:'Administrator MFA required.'},{status:403});
 try{
  const input=z.object({id:z.string().uuid(),designerId:z.string().uuid().nullable(),notes:z.string().max(2000)}).parse(JSON.parse((await boundedBody(request,8192)).toString()));
  const {data,error}=await current.sb.rpc('studio_assign',{draft:input.id,designer:input.designerId,specification:input.notes});
  if(error)throw new Error(error.message);return Response.json({draft:data});
 }catch(error){return Response.json({error:error instanceof Error?error.message:'Assignment failed.'},{status:400});}
}
