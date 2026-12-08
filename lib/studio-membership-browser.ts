import type {CurrentUser} from './current-user';
import {localDraft,countLocalStudioDesigns} from './studio-store';
import {createDemoMembership,demoMembershipSchema,hasStudioSlot,membershipSchema,studioMembershipFor,StudioSlotLimitError,type PaidStudioPlan,type BillingCycle} from './studio-membership';
export const membershipEvent='quijada-studio-membership-changed';
const membershipKey=(id:string)=>`quijada-studio-demo-membership-v1:${id}`;
function localMembership(id:string){try{return demoMembershipSchema.parse(JSON.parse(localStorage.getItem(membershipKey(id))||'null'));}catch{return null;}}
async function responseData(response:Response){const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not load design slots.');return membershipSchema.parse(data.membership);}
export async function readStudioMembership(user:Pick<CurrentUser,'id'|'demo'|'role'>){
 if(user.demo){const used=await countLocalStudioDesigns(user.id);return studioMembershipFor(user.role,used,localMembership(user.id));}
 return responseData(await fetch('/api/studio/membership',{cache:'no-store'}));
}
export async function activateDemoMembership(user:CurrentUser,plan:PaidStudioPlan,cycle:BillingCycle){
 if(user.role!=='customer'||user.guest)throw new Error('Customer account required.');
 const next=createDemoMembership(plan,cycle);
 if(user.demo)localStorage.setItem(membershipKey(user.id),JSON.stringify(next));
 else await responseData(await fetch('/api/studio/membership',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'activate',plan,cycle})}));
 window.dispatchEvent(new Event(membershipEvent));
}
export async function resetDemoMembership(user:CurrentUser){
 if(user.role!=='customer'||user.guest)throw new Error('Customer account required.');
 if(user.demo)localStorage.removeItem(membershipKey(user.id));
 else await responseData(await fetch('/api/studio/membership',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'reset'})}));
 window.dispatchEvent(new Event(membershipEvent));
}
/** Preflight before costly composition/uploads; DB/IDB also enforce at commit. */
export async function studioSaveCapacity(user:CurrentUser,draftId?:string):Promise<number|null>{
 if(user.role!=='customer')return null;
 if(draftId){
  if(user.demo){const existing=await localDraft(draftId);if(existing?.owner_id===user.id)return null;}
  else{
   const response=await fetch(`/api/studio/drafts?id=${encodeURIComponent(draftId)}`,{cache:'no-store'}),data=await response.json();
   if(!response.ok)throw new Error(data.error||'Could not verify the saved design.');
   if(data.drafts?.some((d:{id:string;owner_id:string})=>d.id===draftId&&d.owner_id===user.id))return null;
  }
 }
 const membership=await readStudioMembership(user);if(!hasStudioSlot(membership))throw new StudioSlotLimitError();return membership.limit;
}
