"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useShop} from './ShopProvider';
import {LiquidDialog} from './ShopUI';
import {currency} from '@/lib/shop';
import {activateDemoMembership,membershipEvent,readStudioMembership,resetDemoMembership} from '@/lib/studio-membership-browser';
import {studioMembershipFor,studioPlanNames,studioPrice,type BillingCycle,type PaidStudioPlan,type StudioMembership} from '@/lib/studio-membership';

type Access={membership:StudioMembership|null;error:string;refresh:()=>Promise<void>;openPlans:()=>void};
const MembershipContext=createContext<Access|null>(null);
export function useStudioMembership(){const value=useContext(MembershipContext);if(!value)throw new Error('Studio membership provider missing.');return value;}
export default function StudioMembershipProvider({children}:{children:ReactNode}){
 const {user}=useShop();
 const [membership,setMembership]=useState<StudioMembership|null>(null),[error,setError]=useState(''),[open,setOpen]=useState(false);
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  const version=++generation.current;
  try{
   const next=user.guest||user.role!=='customer'?await Promise.resolve(studioMembershipFor(user.role,0,null)):await readStudioMembership({id:user.id,role:user.role,demo:user.demo});
   if(version===generation.current){setMembership(next);setError('');}
  }catch(e){if(version===generation.current){setMembership(null);setError(e instanceof Error?e.message:'Could not verify design slots.');}}
 },[user.id,user.role,user.demo,user.guest]); // Identity values, not the provider's fresh object.
 useEffect(()=>{
  const update=()=>void refresh();update();
  window.addEventListener(membershipEvent,update);window.addEventListener('storage',update);window.addEventListener('focus',update);
  const timer=window.setInterval(update,60000);
  return()=>{clearInterval(timer);window.removeEventListener(membershipEvent,update);window.removeEventListener('storage',update);window.removeEventListener('focus',update);};
 },[refresh]);
 const openPlans=useCallback(()=>setOpen(true),[]);
 return <MembershipContext.Provider value={{membership,error,refresh,openPlans}}>{children}{!user.guest&&open&&<PlanDialog onClose={()=>setOpen(false)}/>}</MembershipContext.Provider>;
}
export function StudioMembershipSummary({compact=false}:{compact?:boolean}){
 const {user}=useShop(),{membership,error,refresh,openPlans}=useStudioMembership();
 if(user.role!=='customer'||user.guest)return null;
 if(error)return <section className="studio-capacity" role="alert"><p>{error}</p><button className="btn btn-ghost" onClick={()=>void refresh()}>Retry design slots</button></section>;
 if(!membership)return <p role="status">Checking your design slots...</p>;
 const {limit,used,plan}=membership;
 return <section className={`studio-capacity ${compact?'is-compact':''}`} aria-label="Design slot usage">
  <div className="studio-capacity-heading"><div><strong>{used} / {limit===null?'Unlimited':limit} saved designs</strong><span>{studioPlanNames[plan]}{membership.isDemo?' · Demo membership':''}</span></div><button className="btn btn-ghost" onClick={openPlans}>{plan==='free'?'Upgrade slots':'Manage plan'}</button></div>
  {!compact&&<><p>Each saved garment uses one slot. Revisions and browser recovery use no extra slots. Catalog browsing stays free.</p>
   {limit!==null&&<div className="studio-slot-grid" aria-label={`${limit} available design slots`}>{Array.from({length:limit},(_,i)=><div key={i} className={`studio-slot ${i<used?'is-used':''}`}><b>Slot {i+1}</b><span>{i<used?'In use':'Available'}</span></div>)}<button className="studio-slot is-locked" onClick={openPlans}><b>More design slots</b><span>Premium demo plans</span></button></div>}
   {limit!==null&&used>=limit&&<p className="studio-capacity-warning">{used>limit?'Your existing designs are kept.':'All your slots are in use.'} You can keep editing saved designs; upgrade to save another one.</p>}
  </>}
 </section>;
}
export function StudioMembershipSettings(){
 const {user}=useShop(),{openPlans,membership}=useStudioMembership();
 return <section className="glass card editor"><h2>Design plans</h2><p>Free customer accounts include four saved design slots. Premium plans add capacity; they do not change order, review or publication permissions.</p><p><b>Demo only. No payment is processed.</b> No card information is collected and nothing renews or charges automatically.</p>
  {user.role==='customer'?<><StudioMembershipSummary/>{membership?.expiresAt&&<p>Demo access ends {new Date(membership.expiresAt).toLocaleDateString()}. Existing designs remain available after expiry.</p>}</>:<p>Your {user.role} role has unlimited work slots. Customer subscriptions are not required for shop roles.</p>}
  <button className="btn btn-primary" onClick={openPlans}>View demo plans</button>
 </section>;
}
function PlanDialog({onClose}:{onClose:()=>void}){
 const {user}=useShop(),{membership,refresh}=useStudioMembership();
 const [cycle,setCycle]=useState<'monthly'|'yearly'>('monthly'),[selected,setSelected]=useState<{plan:PaidStudioPlan;cycle:BillingCycle}|null>(null),[reset,setReset]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const customer=user.role==='customer';
 async function activate(){if(!selected)return;setBusy(true);setError('');try{await activateDemoMembership(user,selected.plan,selected.cycle);await refresh();setSelected(null);setNotice('Demo plan activated. No payment was processed.');}catch(e){setError(e instanceof Error?e.message:'Could not activate the demo plan.');}finally{setBusy(false);}}
 return <LiquidDialog open onClose={()=>{if(!busy)onClose();}} title="Design subscription plans" className="studio-plan-dialog">
  <div className="dialog-top"><div><span className="membership-demo-tag">DEMO · NO PAYMENT</span><h2>More room for your ideas</h2></div><button className="btn btn-ghost" disabled={busy} onClick={onClose}>Close</button></div>
  <p>Start with four free designs. Unlock more saved slots with a simulated premium membership.</p>
  <p className="plan-demo-notice">This is a demonstration. No money is charged, no payment details are requested, and there is no automatic renewal.</p>
  {notice&&<p role="status" className="success-message">{notice}</p>}{error&&<p role="alert" className="field-error">{error}</p>}
  {selected?<section className="plan-confirmation" aria-label="Confirm demo plan"><h3>Activate {studioPlanNames[selected.plan]}?</h3><p><b>{currency(studioPrice(selected.plan,selected.cycle).total)}</b> {selected.cycle==='once'?'one-time demo price':`per ${selected.cycle==='yearly'?'year':'month'} (demo price)`}</p><p>No payment will be processed. This replaces your current demo plan and starts a new period today. {selected.cycle==='once'?'Permanent demo access has no expiration.':'Access ends after this calendar month/year period unless you simulate another activation.'}</p><p>Existing designs are preserved even if the new limit is lower than your saved count.</p><button className="btn btn-primary" disabled={busy} onClick={()=>void activate()}>{busy?'Activating...':'Activate demo plan'}</button><button className="btn btn-ghost" disabled={busy} onClick={()=>setSelected(null)}>Back to plans</button></section>:
   reset?<section className="plan-confirmation"><h3>End demo membership now?</h3><p>Your account returns to four slots immediately. Every saved design stays accessible and editable. Saving another design is blocked when the free allowance is already full. No refund or payment occurs.</p><button className="btn btn-danger" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await resetDemoMembership(user);await refresh();setReset(false);setNotice('Returned to the free plan. Your designs are preserved.');}catch(e){setError(e instanceof Error?e.message:'Could not reset the demo plan.');}finally{setBusy(false);}}}>End demo membership</button><button className="btn btn-ghost" disabled={busy} onClick={()=>setReset(false)}>Keep current plan</button></section>:
   <><div className="plan-cycle" role="group" aria-label="Subscription billing period">{(['monthly','yearly'] as const).map(option=><button key={option} aria-pressed={cycle===option} onClick={()=>setCycle(option)}>{option==='monthly'?'Monthly':'Yearly'}<span className="plan-discount">{option==='monthly'?'15% OFF':'25% OFF'}</span></button>)}</div>
    {!customer&&<p className="muted">These are customer plans. Your shop role already has unlimited work slots; activation is available on customer accounts.</p>}
    <div className="studio-plan-grid">{(['ten','unlimited','lifetime'] as const).map(plan=>{
     const billing=plan==='lifetime'?'once':cycle,price=studioPrice(plan,billing);
     return <article key={plan} className="studio-plan-card" aria-label={`${studioPlanNames[plan]} plan`}><div className="plan-card-heading"><h3>{studioPlanNames[plan]}</h3>{price.discount>0?<span className="plan-discount">{price.discount}% OFF</span>:<span className="plan-permanent-tag">ONE TIME</span>}</div><p>{plan==='ten'?'10 saved designs':'Unlimited saved designs'}</p>
      {price.discount>0&&<p className="plan-original"><s>{currency(price.base)}</s> <span>regular {cycle==='yearly'?'yearly':'monthly'} total</span></p>}
      <p className="plan-price">{currency(price.total)}<span> / {billing==='once'?'once':billing==='yearly'?'year':'month'}</span></p>
      <p>{price.discount>0?`Save ${currency(price.saved)} (${price.discount}%).`:'Permanent unlimited demo access.'}</p><p className="muted">{billing==='yearly'?'12 months of access. Discount applies to 12× the base monthly price.':billing==='monthly'?'One calendar month of access.':'No expiry; no recurring subscription.'}</p>
      <button className="btn btn-primary" disabled={!customer||busy} onClick={()=>{setNotice('');setError('');setSelected({plan,cycle:billing});}}>Choose demo plan</button>
     </article>;
    })}</div>
    {customer&&membership?.isDemo&&<div className="plan-current"><p>Current: <b>{studioPlanNames[membership.plan]}</b>{membership.expiresAt?` · Ends ${new Date(membership.expiresAt).toLocaleDateString()}`:' · No expiry'}</p><button className="btn btn-ghost" onClick={()=>setReset(true)}>End demo membership</button></div>}
    <p className="membership-fine-print">Slots count saved Studio designs across every status, including submitted and published designs. Updating a revision does not use another slot. Upper and lower garments count separately. Imported or duplicated work uses a slot when saved. Existing designs are never deleted when a plan expires.</p>
   </>}
 </LiquidDialog>;
}
