import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dressStyles,compatibleFits} from '../lib/dress-styles';
import {createStudioDocument,studioDocumentSchema,applicablePanels,incompletePanels} from '../lib/studio-document';
import {templateFor,panelCentimeters} from '../lib/studio-compositor';
import {garmentTemplatePath,previewSizes} from '../lib/garment-assets';

test('all thirteen dress styles ship distinct complete female XS–XXL assets and fitted templates',async()=>{
  const hashes=new Set<string>();
  for(const style of dressStyles){
    const template=templateFor('Dress',style.id);
    assert.equal(template.id,style.uvTemplateId);assert.equal(Object.keys(template.variants).length,6);
    assert.deepEqual(template.panels.map(panel=>panel.id).sort(),[...style.printableRegions].sort());
    assert.deepEqual(compatibleFits('Dress',style.id),['female']);
    for(const size of previewSizes){
      const variant=template.variants[`female_${size}`];
      assert.equal(garmentTemplatePath('Dress',size,'female',style.id),variant.asset);
      assert.equal(garmentTemplatePath('Dress',size,'male',style.id),undefined);
      const bytes=await readFile(`public${variant.asset}`);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),variant.sha256);
      assert.ok(!hashes.has(variant.sha256));hashes.add(variant.sha256);
      assert.ok(variant.triangles<40000);assert.ok(bytes.length<1500000);
      const doc={...createStudioDocument('Dress'),dressStyle:style.id,size};
      assert.ok(studioDocumentSchema.safeParse(doc).success);
      for(const panel of applicablePanels('Dress',style.id))assert.ok(panelCentimeters(doc,panel).every(n=>Number.isFinite(n)&&n>0));
      for(const suffix of ['mask','outline','bleed-mask'])assert.ok((await stat(`public/assets/3d/studio/${template.id}/boundaries/female_${size}-${suffix}.png`)).size>100);
    }
    for(const url of [template.mask,template.guidePng,template.guideSvg,template.blank,template.example])assert.ok((await stat(`public${url}`)).size>100);
  }
  assert.equal(hashes.size,78);
});

test('dress validation rejects incompatible fits/panels, and submission includes sleeves/cuffs/waist',()=>{
  const doc={...createStudioDocument('Dress'),dressStyle:'shirt-dress',mode:'B' as const};
  assert.equal(studioDocumentSchema.safeParse({...doc,sex:'male'}).success,false);
  assert.equal(studioDocumentSchema.safeParse({...doc,category:'Jersey'}).success,false);
  assert.equal(studioDocumentSchema.safeParse({...doc,dressStyle:'unknown'}).success,false);
  assert.ok(incompletePanels(doc).includes('leftCuff'));assert.ok(incompletePanels(doc).includes('waistband'));
  assert.deepEqual(incompletePanels({...doc,confirmedBlankPanels:applicablePanels('Dress',doc.dressStyle)}),[]);
  assert.deepEqual(applicablePanels('Dress','sheath'),['front','back','collar']);
});

test('historical dresses retain both fit families and their original template and asset URLs',()=>{
  assert.equal(templateFor('Dress').id,'dress');
  assert.equal(Object.keys(templateFor('Dress').variants).length,12);
  assert.equal(garmentTemplatePath('Dress','M','male'),'/assets/3d/v2/glb/garment_dress_male_M.glb');
  assert.deepEqual(compatibleFits('Dress'),['male','female']);
  const legacy={...createStudioDocument('Dress'),dressStyle:undefined,sex:'male'};
  assert.ok(studioDocumentSchema.safeParse(legacy).success);
});
