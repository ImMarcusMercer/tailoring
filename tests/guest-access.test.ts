import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NextRequest} from 'next/server';
import {guestCookie,isPublicBrowsePath,signInFor} from '../lib/guest-access';
import {publicCatalogState} from '../lib/public-catalog';
import {seedState,isStaff,applyCommand} from '../lib/shop';
import {canAccess,isCustomerRole} from '../lib/permissions';
import {updateSession} from '../lib/supabase/proxy';

test('guest catalog projection exposes published products and visible public review fields only',()=>{
 const source=seedState(),published=source.designs[0];
 const input={designs:[{...published,created_by:'private-owner',studio_snapshot:{draftId:'private-draft',revision:3,templateVersion:'retail-panels-v2-uv1',atlasUrl:'/api/studio/assets/example',document:{secret:'original-document'},variantAtlases:{female_M:'/api/studio/assets/example'}}},{...published,id:'hidden',is_published:false}],reviews:[{id:'visible',design_id:published.id,rating:5,comment:'Visible review',author_id:'private-profile'},{id:'hidden-review',design_id:'hidden',rating:1,comment:'Hidden design review'}],orders:source.orders,profiles:source.profiles};
 const state=publicCatalogState(input);
 assert.equal(state.designs.length,1);assert.equal(state.designs[0].studio_snapshot?.draftId,'');
 assert.equal(state.designs[0].studio_snapshot?.document,undefined);assert.equal(state.design_reviews.length,1);assert.equal(state.design_reviews[0].author_id,'');
 for(const table of ['orders','customers','profiles','payments','inventory_transactions'] as const)assert.deepEqual(state[table],[]);
 assert.doesNotMatch(JSON.stringify(state),/private-owner|private-profile|private-draft|original-document/);
});

test('designer is a supported self-service role without staff or publishing privileges pending approval',()=>{
 assert.equal(isCustomerRole('designer'),true);assert.equal(isStaff('designer'),false);
 assert.equal(canAccess('designer','designs'),true);assert.equal(canAccess('designer','settings'),true);
 for(const section of ['customers','inventory','suppliers','reports','audit','designAdmin'] as const)assert.equal(canAccess('designer',section),false);
 assert.throws(()=>applyCommand(seedState(),{type:'order.status',id:'ORD-2026-0018',status:'cancelled',notes:''},{id:'designer-user',display_name:'Designer',role:'designer'}),/Staff access/);
});

test('guest sign-in destinations are local and retain the selected order size',()=>{
 const destination='/orders/new?design=design-1&size=XL&sex=female';
 assert.equal(new URL(signInFor(destination),'https://shop.test').searchParams.get('next'),destination);
 for(const bad of ['https://evil.test','//evil.test','/\\evil.test'])assert.equal(new URL(signInFor(bad),'https://shop.test').searchParams.get('next'),'/designs');
 assert.equal(isPublicBrowsePath('/designs'),true);assert.equal(isPublicBrowsePath('/designs/studio'),false);assert.equal(isPublicBrowsePath('/api/studio/drafts'),false);
});

test('guest preview blocks private routes and returns JSON 401 for private APIs',async context=>{
 const previous=process.env.NEXT_PUBLIC_DEMO_MODE;process.env.NEXT_PUBLIC_DEMO_MODE='true';
 context.after(()=>{if(previous===undefined)delete process.env.NEXT_PUBLIC_DEMO_MODE;else process.env.NEXT_PUBLIC_DEMO_MODE=previous;});
 const request=(path:string)=>new NextRequest('http://localhost'+path,{headers:{cookie:`${guestCookie}=1`}});
 assert.equal((await updateSession(request('/designs'))).headers.get('x-middleware-next'),'1');
 const response=await updateSession(request('/orders/new?design=public&size=XL'));
 assert.equal(response.status,307);assert.equal(new URL(response.headers.get('location')!).searchParams.get('next'),'/orders/new?design=public&size=XL');
 for(const path of ['/api/studio/drafts','/api/studio/publish','/api/custom-design/generate','/api/admin/users/invite']){
  const denied=await updateSession(request(path));assert.equal(denied.status,401);assert.match((await denied.json()).error,/Sign in/);
 }
});
