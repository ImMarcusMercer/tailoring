"use client";
import {useState} from 'react';
import {useShop} from './ShopProvider';
import {currency,isAdmin,isStaff,label,type RefundRequest} from '@/lib/shop';
import {Field,SaveForm,value,number} from './ShopUI';
export default function RefundWorkflow({orderId}:{orderId?:string}){
 const {state,user,execute}=useShop();const [version,setVersion]=useState(0);
 if(!isStaff(user.role))return null;
 const requests=(state.refund_requests||[]).filter(r=>(!orderId||r.order_id===orderId)&&(isAdmin(user.role)||r.requested_by===user.id));
 return <section className="glass card editor" aria-label="Refund approvals"><h2>Refund approvals</h2><p>Request approval before refunding money. An administrator approves the amount and method; record the refund only after the money has actually been returned.</p>
 <details><summary>Request a refund</summary><SaveForm key={version} button="Submit refund request" onDone={()=>setVersion(n=>n+1)} onSave={async f=>execute({type:'refund.request',id:value(f,'_requestId'),order_id:value(f,'order_id'),amount:number(f,'amount'),method:value(f,'method') as RefundRequest['method'],reason:value(f,'reason')})}><div className="form-grid"><Field label="Refund order" name="order_id" value={orderId}><option value="">Select order</option>{state.orders.map(o=><option key={o.id} value={o.id}>{o.order_number}</option>)}</Field><Field label="Requested refund amount" name="amount" type="number" min={0.01} step="0.01"/><Field label="Refund method" name="method">{['shop','bank','ewallet','card'].map(m=><option key={m} value={m}>{label(m)}</option>)}</Field><Field label="Refund reason" name="reason" type="textarea" minLength={5} maxLength={2000}/></div></SaveForm></details>
 {!requests.length&&<p>No refund requests.</p>}
 {[...requests].reverse().map(r=><article key={r.id} className="glass card" aria-label={`Refund request ${r.id}`}><h3>{state.orders.find(o=>o.id===r.order_id)?.order_number} · {currency(r.amount)}</h3><p>{label(r.status)} · {label(r.method)} · {r.reason}</p>{r.review_note&&<p>Review: {r.review_note}</p>}
 {isAdmin(user.role)&&r.status==='pending'&&<SaveForm button="Review refund request" onSave={async f=>execute({type:'refund.review',id:r.id,decision:value(f,'decision') as 'approved'|'rejected',note:value(f,'note')})}><Field label="Refund decision" name="decision"><option value="approved">Approve refund</option><option value="rejected">Reject refund</option></Field><Field label="Refund review note" name="note" type="textarea" required={false}/></SaveForm>}
 {r.status==='approved'&&<><SaveForm button="Record approved refund" onSave={async f=>execute({type:'payment.record',id:value(f,'_requestId'),order_id:r.order_id,amount:Number(r.amount),method:r.method,status:'refunded',reference:value(f,'reference'),provider:user.demo?'demo':'manual',refund_request_id:r.id})}><p>Approved: {currency(r.amount)} via {label(r.method)}. Recording creates a ledger entry; this app does not move money.</p><Field label="Verified refund reference" name="reference" maxLength={200}/></SaveForm>{isAdmin(user.role)&&<details><summary>Revoke unused approval</summary><SaveForm button="Revoke refund approval" onSave={async f=>execute({type:'refund.review',id:r.id,decision:'rejected',note:value(f,'note')})}><Field label="Reason for revoking approval" name="note" type="textarea" minLength={5}/></SaveForm></details>}</>}
 </article>)}</section>;
}
