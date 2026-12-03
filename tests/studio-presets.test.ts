import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {studioShapeIds,studioShapes,studioPatternIds,studioPatterns,studioLayoutIds} from '../lib/studio-artwork';
import {presetShapeLayer,presetLayoutLayers} from '../lib/studio-presets';
import {createStudioDocument,studioDocumentSchema,parseStudioPackage,studioCategories,applicablePanels} from '../lib/studio-document';

test('legacy rectangles/packages remain unchanged and new vector kinds survive validated packages',()=>{
  for(const category of studioCategories){
    const doc=createStudioDocument(category);
    for(const panel of applicablePanels(category))for(const shape of studioShapeIds){
      const layer=presetShapeLayer(doc,panel,shape,'#1f6f5f');
      const parsed=parseStudioPackage(JSON.stringify({...doc,layers:[layer]}));
      assert.equal(parsed.layers[0].shape,shape);assert.equal(parsed.layers[0].color,'#1f6f5f');assert.equal(parsed.sources.length,0);
      assert.ok(layer.widthCm>0&&layer.heightCm>0);
    }
  }
  const doc=createStudioDocument(),rectangle=presetShapeLayer(doc,'front','rectangle','#ffffff');
  delete rectangle.shape;
  assert.equal(studioDocumentSchema.parse({...doc,layers:[rectangle]}).layers[0].shape,undefined);
  assert.equal(studioDocumentSchema.safeParse({...doc,layers:[{...rectangle,shape:'unknown'}]}).success,false);
});

test('every authored SVG motif and shape renders visible pixels without external artwork',async()=>{
  for(const item of [...studioShapeIds.map(id=>({path:studioShapes[id].path,box:'-.6 -.6 1.2 1.2',stroke:undefined as number|undefined})),...studioPatternIds.map(id=>({...studioPatterns[id],box:'0 0 100 100'}))]){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="${item.box}"><path d="${item.path}" fill="${item.stroke?'none':'#1f6f5f'}" stroke="${item.stroke?'#1f6f5f':'none'}" stroke-width="${item.stroke||0}"/></svg>`;
    const {data,info}=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let pixels=0;for(let i=3;i<data.length;i+=info.channels)if(data[i]>100)pixels++;
    assert.ok(pixels>20,`${item.path}: visible artwork required`);
  }
});

test('all layout presets are editable valid layers on upper and lower parts with independent IDs',()=>{
  for(const category of studioCategories)for(const id of studioLayoutIds){
    const doc=createStudioDocument(category),layers=presetLayoutLayers(doc,['front','back'],id,'#123456','#abcdef');
    assert.ok(layers.length>=4);assert.equal(new Set(layers.map(layer=>layer.id)).size,layers.length);
    assert.ok(layers.every(layer=>layer.purpose==='overlay'&&layer.type==='shape'&&layer.shape));
    const parsed=studioDocumentSchema.parse({...doc,layers});assert.equal(parsed.layers.length,layers.length);
    assert.ok(parsed.layers.some(layer=>layer.color==='#abcdef'));
  }
});
