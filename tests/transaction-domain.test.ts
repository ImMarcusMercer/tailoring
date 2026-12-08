import {test} from 'node:test';
import assert from 'node:assert/strict';
import {applyCommand,seedState,type Command,type Profile} from '../lib/shop';
import {shopDate,validCalendarDate} from '../lib/shop-date';
const owner:Profile={id:'demo-owner',role:'owner',display_name:'Owner'};
const staff:Profile={id:'staff-test',role:'staff',display_name:'Staff'};
function fixture(){
 const state=seedState();
 const order:Extract<Command,{type:'order.create'}>={type:'order.create',id:crypto.randomUUID(),customer_id:state.customers[0].id,customerName:'Audit Customer',phone:'09123456789',design_id:state.designs[0].id,size:'M',quantity:1,jersey_details:[{size:'M',surname:'Audit',jersey_number:'1',sex:'unisex'}],measurement_profile_id:null,due_date:'2099-12-31',notes:'',custom:null,method:'shop',simulate:false};
 return {state:applyCommand(state,order,owner),order};
}
test('demo retry journal survives serialization and rejects changed payloads and actors',()=>{
 const {state,order}=fixture();
 assert.equal(applyCommand(state,order,owner),state);
 const reloaded=JSON.parse(JSON.stringify(state));
 assert.throws(()=>applyCommand(reloaded,{...order,notes:'changed'},owner),/Request ID/);
 assert.throws(()=>applyCommand(reloaded,order,staff),/Request ID/);
});
test('demo production stops after refunds and duplicate receipts do not increase the balance',()=>{
 let {state}=fixture();const order=state.orders.at(-1)!;
 const payment:Extract<Command,{type:'payment.record'}>={type:'payment.record',id:crypto.randomUUID(),order_id:order.id,amount:order.total,method:'bank',reference:'BANK-AUDIT',status:'paid',provider:'manual'};
 state=applyCommand(state,payment,owner);
 assert.throws(()=>applyCommand(state,{...payment,id:crypto.randomUUID(),amount:1,reference:' bank-audit '},owner),/reference already/);
 assert.throws(()=>applyCommand(state,{...payment,amount:1},owner),/Request ID/);
 state=applyCommand(state,{type:'order.status',id:order.id,status:'payment_received',notes:''},owner);
 state=applyCommand(state,{...payment,id:crypto.randomUUID(),status:'refunded',reference:'REFUND-AUDIT'},owner);
 assert.throws(()=>applyCommand(state,{type:'order.status',id:order.id,status:'measurements_confirmed',notes:''},owner),/outstanding payment/);
 state=applyCommand(state,{type:'order.status',id:order.id,status:'cancelled',notes:''},owner);
 assert.equal(state.orders.at(-1)?.status,'cancelled');
});
test('demo stock returns require consumed material, preserve units and validate precision',()=>{
 const fixtureState=fixture(),order=fixtureState.order;let state=fixtureState.state;const item=state.inventory_items[0];
 const stock:Extract<Command,{type:'stock.record'}>={type:'stock.record',id:crypto.randomUUID(),inventory_item_id:item.id,order_id:order.id,transaction_type:'return',quantity:1,unit_cost:0,notes:''};
 assert.throws(()=>applyCommand(state,stock,owner),/consumed stock/);
 state=applyCommand(state,{...stock,transaction_type:'reserve'},owner);
 assert.throws(()=>applyCommand(state,{...stock,transaction_type:'reserve',quantity:2},owner),/Request ID/);
 assert.throws(()=>applyCommand(state,{type:'inventory.save',data:{...item,is_active:false}},owner),/reserved stock/);
 state=applyCommand(state,{...stock,id:crypto.randomUUID(),transaction_type:'consume'},owner);
 state=applyCommand(state,{...stock,id:crypto.randomUUID()},owner);
 assert.throws(()=>applyCommand(state,{...stock,id:crypto.randomUUID()},owner),/consumed stock/);
 assert.throws(()=>applyCommand(state,{...stock,id:crypto.randomUUID(),quantity:0.0001},owner),/multiple/);
 assert.throws(()=>applyCommand(state,{type:'inventory.save',data:{...item,unit:'roll'}},owner),/unit.*ledger/);
});
test('demo staff cannot relink historical customers or move fitting history between orders',()=>{
 const {state,order}=fixture();state.profiles.push({id:'new-customer',role:'customer',display_name:'New customer'});
 const customer=state.customers.find(c=>c.id===order.customer_id)!;
 assert.throws(()=>applyCommand(state,{type:'customer.save',data:{...customer,auth_user_id:'new-customer'}},staff),/account link.*MFA/);
 const fitting={id:crypto.randomUUID(),order_id:state.orders[0].id,scheduled_at:'2099-12-01T09:00:00Z',status:'scheduled' as const,notes:'',adjustment_notes:''};state.fittings.push(fitting);
 assert.throws(()=>applyCommand(state,{type:'fitting.save',data:{...fitting,order_id:order.id}},owner),/fitting.*order/);
});
test('editing a moderated demo review does not restore visibility or overwrite another review',()=>{
 const state=seedState(),review=state.design_reviews[0];review.is_visible=false;
 const author:Profile={id:review.author_id,role:'customer',display_name:'Author'};
 const command:Extract<Command,{type:'review.save'}>={type:'review.save',id:review.id,design_id:review.design_id,rating:4,comment:'Edited review'};
 const edited=applyCommand(state,command,author);assert.equal(edited.design_reviews.find(r=>r.id===review.id)?.is_visible,false);
 assert.throws(()=>applyCommand(state,command,{...author,id:'other-reviewer'}),/another review/);
});
test('shop calendar handles Manila midnight and rejects impossible calendar dates',()=>{
 assert.equal(shopDate('2026-12-07T16:01:00Z'),'2026-12-08');
 assert.equal(shopDate('2026-12-07T15:59:00Z'),'2026-12-07');
 for(const invalid of ['2026-02-30','2026-13-01','2026-2-01','2026-00-01'])assert.equal(validCalendarDate(invalid),false);
 assert.equal(validCalendarDate('2028-02-29'),true);
});
