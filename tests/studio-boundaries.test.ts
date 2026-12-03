import {test} from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import sharp from 'sharp';
import {studioTemplates} from '../lib/studio-compositor';

test('all 108 fitted garments ship nonempty exact UV masks and panel outlines',async()=>{
  let count=0;
  for(const template of studioTemplates)for(const fit of Object.keys(template.variants)){
    const root=`public/assets/3d/studio/${template.id}/boundaries/${fit}`;
    await access(`${root}-mask.png`);await access(`${root}-outline.png`);
    for(const kind of ['mask','outline']){
      const file=sharp(`${root}-${kind}.png`),info=await file.metadata();
      assert.equal(info.width,1024);assert.equal(info.height,1024);assert.equal(info.channels,4);
      const alpha=(await file.stats()).channels[3];assert.equal(alpha.min,0);assert.equal(alpha.max,255);assert.ok(alpha.mean>0&&alpha.mean<255);
    }
    count++;
  }
  assert.equal(count,108);
});
