import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cloudflareImageInput,readCloudflareImage} from '../lib/cloudflare-image';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/8fJ7WQAAAABJRU5ErkJggg==','base64');
test('FLUX uses its documented request schema while other providers retain their inputs',()=>{
  assert.deepEqual(cloudflareImageInput('@cf/black-forest-labs/flux-1-schnell','fabric','shadow',42),{prompt:'fabric',steps:8,seed:42});
  assert.throws(()=>cloudflareImageInput('@cf/black-forest-labs/flux-1-schnell','a'.repeat(2049),'shadow'));
  const other=cloudflareImageInput('another-model','fabric','shadow');
  assert.ok('num_steps' in other);assert.equal(other.num_steps,8);
});
test('Cloudflare binary, nested FLUX image, legacy base64 and data URLs decode to actual MIME',async()=>{
  for(const payload of [{result:{image:png.toString('base64')}},{result:png.toString('base64')},{image:`data:image/jpeg;base64,${png.toString('base64')}`}]){
    const image=await readCloudflareImage(Response.json(payload));assert.equal(image,`data:image/png;base64,${png.toString('base64')}`);
  }
  assert.equal(await readCloudflareImage(new Response(png,{headers:{'Content-Type':'image/png'}})),`data:image/png;base64,${png.toString('base64')}`);
  assert.equal(await readCloudflareImage(Response.json({result:{image:'not an image'}})),'');
});
