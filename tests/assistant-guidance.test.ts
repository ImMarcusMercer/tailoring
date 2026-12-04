import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assistantWorkflowContext} from '../lib/assistant-guidance';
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
