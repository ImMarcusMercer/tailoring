import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decodeDemoState,encodeDemoState} from '../lib/demo-storage';

test('local catalog/order images are stored once without changing artwork or business records',()=>{
  const image=`data:image/png;base64,${'A'.repeat(10000)}`;
  const snapshot={draftId:'draft-1',revision:3,dressStyle:'shirt-dress',atlasUrl:image,variantAtlases:{female_M:image,female_XS:image}};
  const state={designs:[{id:'design-1',front_asset_path:image,back_asset_path:image,studio_snapshot:snapshot}],order_items:Array.from({length:20},(_,id)=>({id,quantity:1,studio_snapshot:structuredClone(snapshot)}))};
  const before=structuredClone(state),encoded=encodeDemoState(state);
  assert.ok(encoded.length<JSON.stringify(state).length/10);
  assert.equal(JSON.parse(encoded).designs[0].front_asset_path,image);
  assert.deepEqual(decodeDemoState(encoded),state);assert.deepEqual(state,before);
});

test('a later catalog edit cannot rebind an old order to the new image',()=>{
  const old=`data:image/webp;base64,${'A'.repeat(1000)}`,next=`data:image/webp;base64,${'B'.repeat(1000)}`;
  const state={designs:[{front:old,back:old}],order_items:[{snapshot:{atlasUrl:old,variantAtlases:{female_M:old}}}]};
  const saved=decodeDemoState<typeof state>(encodeDemoState(state));saved.designs[0]={front:next,back:next};
  const reopened=decodeDemoState<typeof state>(encodeDemoState(saved));
  assert.equal(reopened.designs[0].front,next);assert.equal(reopened.order_items[0].snapshot.atlasUrl,old);
});

test('old plain JSON and unrelated strings remain compatible; broken references fail explicitly',()=>{
  const legacy={designs:[],notes:'salapang-local-image:unrelated'};
  assert.deepEqual(decodeDemoState(JSON.stringify(legacy)),legacy);
  assert.deepEqual(decodeDemoState(encodeDemoState(legacy)),legacy);
  assert.throws(()=>decodeDemoState(JSON.stringify({designs:[],__salapangImageRefs:{version:1,paths:{'salapang-local-image:bad':['missing',0]}}})),/unavailable/);
});
