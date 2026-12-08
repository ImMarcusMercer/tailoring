import {z} from 'zod';
export const paidStudioPlans=['ten','unlimited','lifetime'] as const;
export type PaidStudioPlan=typeof paidStudioPlans[number];
export type BillingCycle='monthly'|'yearly'|'once';
export const studioPlanNames={free:'Free',ten:'Premium 10',unlimited:'Premium Unlimited',lifetime:'Permanent Unlimited',shop:'Shop access'};
export const membershipSchema=z.object({plan:z.enum(['free','ten','unlimited','lifetime','shop']),cycle:z.enum(['monthly','yearly','once']).nullable(),limit:z.number().int().nonnegative().nullable(),used:z.number().int().nonnegative(),expiresAt:z.string().nullable(),isDemo:z.boolean()});
export type StudioMembership=z.infer<typeof membershipSchema>;
export const demoMembershipSchema=z.object({plan:z.enum(paidStudioPlans),cycle:z.enum(['monthly','yearly','once']),startedAt:z.string().datetime(),expiresAt:z.string().datetime().nullable()}).superRefine((v,ctx)=>{
 if((v.plan==='lifetime')!==(v.cycle==='once') || (v.plan==='lifetime')!==(v.expiresAt===null))ctx.addIssue({code:'custom',message:'Invalid plan and billing cycle.'});
});
export type DemoMembership=z.infer<typeof demoMembershipSchema>;
export function studioPrice(plan:PaidStudioPlan,cycle:BillingCycle){
 if(plan==='lifetime'){if(cycle!=='once')throw new Error('Permanent access uses a one-time plan.');return {base:999,total:999,discount:0,saved:0};}
 if(cycle==='once')throw new Error('Choose monthly or yearly.');
 const base=(plan==='ten'?299:499)*(cycle==='yearly'?12:1),discount=cycle==='yearly'?25:15;
 const total=Math.round(base*(100-discount))/100;
 return {base,total,discount,saved:Math.round((base-total)*100)/100};
}
export function createDemoMembership(plan:PaidStudioPlan,cycle:BillingCycle,now=new Date()):DemoMembership{
 studioPrice(plan,cycle);
 let expiresAt:string|null=null;
 if(cycle!=='once'){
  const end=new Date(now),day=end.getUTCDate();end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+(cycle==='yearly'?12:1));
  const max=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();end.setUTCDate(Math.min(day,max));expiresAt=end.toISOString();
 }
 return demoMembershipSchema.parse({plan,cycle,startedAt:now.toISOString(),expiresAt});
}
export function studioMembershipFor(role:string,used:number,input:unknown,now=Date.now()):StudioMembership{
 if(role!=='customer')return {plan:'shop',cycle:null,limit:null,used,expiresAt:null,isDemo:false};
 const result=demoMembershipSchema.safeParse(input);
 if(!result.success || (result.data.expiresAt!==null&&Date.parse(result.data.expiresAt)<=now))return {plan:'free',cycle:null,limit:4,used,expiresAt:null,isDemo:false};
 const m=result.data;return {plan:m.plan,cycle:m.cycle,limit:m.plan==='ten'?10:null,used,expiresAt:m.expiresAt,isDemo:true};
}
export function hasStudioSlot(m:StudioMembership){return m.limit===null||m.used<m.limit;}
export class StudioSlotLimitError extends Error{constructor(){super('Design slot limit reached. Upgrade your demo plan to save another design. Your existing work is preserved.');this.name='StudioSlotLimitError';}}
