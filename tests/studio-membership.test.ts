import {test} from 'node:test';
import assert from 'node:assert/strict';
import {studioPrice,createDemoMembership,studioMembershipFor,hasStudioSlot,demoMembershipSchema} from '../lib/studio-membership';
test('monthly and yearly prices apply the requested discounts exactly',()=>{
 assert.deepEqual(studioPrice('ten','monthly'),{base:299,total:254.15,discount:15,saved:44.85});
 assert.deepEqual(studioPrice('unlimited','monthly'),{base:499,total:424.15,discount:15,saved:74.85});
 assert.deepEqual(studioPrice('ten','yearly'),{base:3588,total:2691,discount:25,saved:897});
 assert.deepEqual(studioPrice('unlimited','yearly'),{base:5988,total:4491,discount:25,saved:1497});
 assert.deepEqual(studioPrice('lifetime','once'),{base:999,total:999,discount:0,saved:0});
 assert.throws(()=>studioPrice('lifetime','yearly'));assert.throws(()=>studioPrice('ten','once'));
});
test('calendar membership expiry clamps month ends and leap years',()=>{
 assert.equal(createDemoMembership('ten','monthly',new Date('2028-01-31T12:00:00Z')).expiresAt,'2028-02-29T12:00:00.000Z');
 assert.equal(createDemoMembership('unlimited','yearly',new Date('2028-02-29T12:00:00Z')).expiresAt,'2029-02-28T12:00:00.000Z');
 assert.equal(createDemoMembership('lifetime','once').expiresAt,null);
});
test('free/paid capacity and expiry preserve the used count and exempt shop roles',()=>{
 const now=Date.parse('2026-12-08T00:00:00Z'),paid=createDemoMembership('ten','monthly',new Date(now));
 assert.equal(hasStudioSlot(studioMembershipFor('customer',4,null,now)),false);
 assert.equal(studioMembershipFor('customer',4,paid,now).limit,10);
 const expired=studioMembershipFor('customer',10,paid,Date.parse(paid.expiresAt!));
 assert.equal(expired.plan,'free');assert.equal(expired.used,10);assert.equal(hasStudioSlot(expired),false);
 for(const role of ['designer','staff','admin','owner'])assert.equal(studioMembershipFor(role,100,null,now).limit,null);
 assert.equal(demoMembershipSchema.safeParse({...paid,cycle:'once'}).success,false);
 assert.equal(studioMembershipFor('customer',0,{plan:'fake'},now).limit,4);
});
