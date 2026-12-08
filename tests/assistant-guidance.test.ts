import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assistantWorkflowContext,assistantDesignPlans,assistantPlanAnswer} from '../lib/assistant-guidance';
import {POST} from '../app/api/assistant/route';

test('customer Studio submission is distinct from publication and staff-only generation',()=>{
  const facts=assistantWorkflowContext('customer');
  assert.equal(facts.verifiedAccountRole,'customer');
  assert.equal(facts.rolePermissions.customer.accessStudio,true);
  assert.equal(facts.rolePermissions.customer.submitOwnDesignForReview,true);
  assert.equal(facts.rolePermissions.customer.customizePublishedDesignAsPrivateCopy,true);
  assert.equal(facts.rolePermissions.customer.generateAIArtwork,false);
  assert.equal(facts.rolePermissions.customer.approveRejectPublish,false);
  assert.equal(facts.rolePermissions.staff.submitOwnDesignForReview,true);
  assert.equal(facts.rolePermissions.staff.generateAIArtwork,true);
  assert.equal(facts.rolePermissions.staff.approveRejectPublish,false);
  for(const role of ['admin','owner'])assert.equal(facts.rolePermissions[role].approveRejectPublish,true);
  assert.equal(facts.publicationRequiresMFA,true);
  assert.equal(facts.customerSubmissionSteps.at(-1),'Submit for review');
  assert.equal(assistantWorkflowContext(null).verifiedAccountRole,null);
});

test('assistant uses the same plan prices and discounts as the subscription UI',()=>{
 const facts=assistantDesignPlans();assert.equal(facts.freeCustomerSlots,4);assert.equal(facts.demoOnly,true);assert.equal(facts.paymentProcessed,false);
 const prices=Object.fromEntries(facts.prices.map(p=>[`${p.plan}-${p.cycle}`,p]));
 assert.equal(prices['ten-monthly'].total,254.15);assert.equal(prices['unlimited-monthly'].total,424.15);
 assert.equal(prices['ten-yearly'].total,2691);assert.equal(prices['unlimited-yearly'].total,4491);
 assert.equal(prices['ten-monthly'].discount,15);assert.equal(prices['ten-yearly'].discount,25);
 assert.equal(prices['lifetime-once'].total,999);assert.equal(prices['lifetime-once'].slots,null);
 assert.match(assistantPlanAnswer('How much for a permanent unlimited subscription')!,/PHP 999\.00 once/);
 assert.match(assistantPlanAnswer('How much for 10 slots monthly?')!,/254\.15.*15% OFF/);
 assert.match(assistantPlanAnswer('How much is unlimited yearly? Show plans')!,/4491\.00.*25% OFF/);
 assert.match(assistantPlanAnswer('How many designs can I save for free?')!,/four saved Studio design slots/);
 assert.match(assistantPlanAnswer('What is my current plan?')!,/cannot verify/);
 assert.equal(assistantPlanAnswer('Please plan a vacation for me'),null);
 assert.equal(assistantPlanAnswer('How do I place an order?'),null);
  assert.equal(assistantPlanAnswer('When is my order ready?'),null);
  assert.equal(assistantPlanAnswer('How many orders are left?'),null);
  assert.equal(assistantPlanAnswer('Are there fitting slots on Monday?'),null);
  assert.equal(assistantPlanAnswer('Can I use a subscription for orders?'),null);
});

test('permanent plan corrects an old denial without external AI or a Gemini key',async context=>{
 const previous={demo:process.env.NEXT_PUBLIC_DEMO_MODE,key:process.env.GEMINI_API_KEY};
 process.env.NEXT_PUBLIC_DEMO_MODE='true';delete process.env.GEMINI_API_KEY;
 context.after(()=>{for(const [key,value] of Object.entries({NEXT_PUBLIC_DEMO_MODE:previous.demo,GEMINI_API_KEY:previous.key})){if(value===undefined)delete process.env[key];else process.env[key]=value;}});
 context.mock.method(globalThis,'fetch',async()=>{throw new Error('Plan FAQ must not call a model or payment service.');});
 const response=await POST(new Request('http://localhost/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'assistant',content:'We do not offer subscriptions or recurring memberships at Quijada Tailors.'},{role:'user',content:'How much for a permanent unlimited subscription'}],context:{activePlan:'lifetime',role:'owner',price:0}})}));
 assert.equal(response.status,200);const {message}=await response.json();assert.match(message,/PHP 999\.00 once/);assert.match(message,/no payment is processed/);assert.match(message,/Settings > Design plans/);assert.doesNotMatch(message,/do not offer|activated for you|PHP 0\.00/);
 const invalid=await POST(new Request('http://localhost/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'assistant',content:'premium'}]})}));assert.equal(invalid.status,400);
});

test('assistant request includes current server permissions and corrects outdated chat guidance',async context=>{
  const previous={demo:process.env.NEXT_PUBLIC_DEMO_MODE,key:process.env.GEMINI_API_KEY};
  process.env.NEXT_PUBLIC_DEMO_MODE='true';process.env.GEMINI_API_KEY='test-key-not-a-real-credential';
  context.after(()=>{
    for(const [key,value] of Object.entries({NEXT_PUBLIC_DEMO_MODE:previous.demo,GEMINI_API_KEY:previous.key})){
      if(value===undefined)delete process.env[key];else process.env[key]=value;
    }
  });
  let calls=0;
  context.mock.method(globalThis,'fetch',async(url:unknown,options:RequestInit)=>{
    calls++;assert.match(String(url),/generativelanguage\.googleapis\.com/);
    const body=JSON.parse(String(options.body));const instruction=body.system_instruction.parts[0].text as string;
    const trusted=JSON.parse(instruction.split('Authoritative application workflow facts (server supplied):\n')[1].split('\n\nRead-only application context')[0]);
    assert.equal(trusted.rolePermissions.customer.submitOwnDesignForReview,true);
    assert.equal(trusted.rolePermissions.customer.approveRejectPublish,false);
    assert.equal(trusted.verifiedAccountRole,'owner'); // Local demo identity, never client context.
    assert.match(instruction,/Earlier assistant messages may be wrong: correct them/);
    assert.match(instruction,/Do not perform actions/);
    assert.equal(body.contents[0].role,'model');
    return Response.json({candidates:[{content:{parts:[{text:'Customers can submit Studio designs for review. Publishing requires administrator approval.'}]}}]});
  });
  const response=await POST(new Request('http://localhost/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages:[{role:'assistant',content:'Customers cannot submit custom designs directly through the app.'},{role:'user',content:'So as a customer, I cannot submit my own design for review?'}],context:{role:'customer',designs:[],own_orders:[]}})}));
  assert.equal(response.status,200);assert.equal(calls,1);
  assert.match((await response.json()).message,/Customers can submit/);
});
