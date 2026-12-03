import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createStudioDocument} from '../lib/studio-document';
import {persistStudioDocument} from '../lib/studio-store';

test('private source uploads are bounded, deduplicated and preserve the editable original',async context=>{
  const doc=createStudioDocument();
  const urls=Array.from({length:5},(_,i)=>`data:image/png;base64,${Buffer.from([137,80,78,71,13,10,26,10,i]).toString('base64')}`);
  doc.sources=[...urls,urls[0]].map((url,index)=>({id:crypto.randomUUID(),name:`Source ${index}`,url,originalUrl:url,width:1,height:1,provenance:'uploaded'}));
  let active=0,max=0,calls=0;
  context.mock.method(globalThis,'fetch',async(_input:unknown,options:RequestInit)=>{
    calls++;active++;max=Math.max(max,active);assert.ok(options.body instanceof Blob);
    await new Promise(resolve=>setTimeout(resolve,5));active--;
    const id=crypto.randomUUID();return Response.json({id,url:`/api/studio/assets/${id}`});
  });
  const progress:number[]=[];
  const saved=await persistStudioDocument(doc,(done,total)=>{assert.equal(total,5);progress.push(done);});
  assert.equal(calls,5);assert.equal(max,3);assert.deepEqual(progress,[1,2,3,4,5]);
  assert.equal(saved.sources[0].url,saved.sources[5].url);
  for(const source of saved.sources){assert.match(source.url,/^\/api\/studio\/assets\//);assert.equal(source.originalUrl,source.url);}
  assert.equal(doc.sources[0].url,urls[0]);
});
