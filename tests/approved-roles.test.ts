import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,seedState,paid,type Command,type Profile} from '../lib/shop';
import {canAccess,canGenerateArtwork} from '../lib/permissions';
import {assistantWorkflowContext} from '../lib/assistant-guidance';
const owner:Profile={id:'demo-owner',role:'owner',display_name:'Owner'},staff:Profile={id:'staff',role:'staff',display_name:'Staff'};
test('approved designer capabilities add artwork without operational permissions',()=>{
 assert.equal(canGenerateArtwork('designer'),true);assert.equal(canGenerateArtwork('customer'),false);
 for(const section of ['customers','inventory','suppliers','reports','audit','designAdmin'] as const)assert.equal(canAccess('designer',section),false);
 assert.equal(assistantWorkflowContext('designer').rolePermissions.designer.generateAIArtwork,true);
 assert.equal(assistantWorkflowContext('staff').staffRefundsRequireAdministratorApproval,true);
 assert.equal(assistantWorkflowContext('designer').rolePermissions.designer.approveRefunds,false);
});
test('local staff refunds require a matching approval, persist and cannot be recorded twice',()=>{
 let state=seedState();const order=state.orders[0];state.payments=state.payments.filter(p=>p.order_id!==order.id);state.payments.push({id:'receipt',order_id:order.id,amount:100,method:'shop',reference:'PAID',status:'paid',provider:'manual',created_at:new Date().toISOString()});
 const request:Extract<Command,{type:'refund.request'}>={type:'refund.request',id:crypto.randomUUID(),order_id:order.id,amount:60,method:'shop',reason:'Customer cancelled order'};
 const payment:Extract<Command,{type:'payment.record'}>={type:'payment.record',id:crypto.randomUUID(),order_id:order.id,amount:60,method:'shop',reference:'REFUNDED',status:'refunded',provider:'manual',refund_request_id:request.id};
 assert.throws(()=>applyCommand(state,{...payment,refund_request_id:null},staff),/Administrator approval/);
 state=applyCommand(state,request,staff);assert.equal(applyCommand(state,request,staff),state);
 assert.throws(()=>applyCommand(state,payment,staff),/matching unused/);
 assert.throws(()=>applyCommand(state,{type:'refund.review',id:request.id,decision:'approved',note:''},staff),/Administrator/);
 state=applyCommand(state,{type:'refund.review',id:request.id,decision:'approved',note:'Verified'},owner);
 assert.throws(()=>applyCommand(state,{...payment,amount:61},staff),/matching unused/);
 state=applyCommand(state,payment,staff);state=JSON.parse(JSON.stringify(state));
 assert.equal(paid(state,order.id),40);assert.equal(state.refund_requests?.[0].status,'recorded');
 assert.equal(applyCommand(state,payment,staff),state);
 assert.throws(()=>applyCommand(state,{...payment,id:crypto.randomUUID(),reference:'SECOND'},staff),/matching unused/);
});
