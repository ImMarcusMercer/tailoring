import {test,expect} from './studio-test';
import {readFile,mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import {createStudioDocument,initialCrop} from '../lib/studio-document';
import {parseStudioModelGlb,studioTransferFormat} from '../lib/studio-transfer';
import {studioTutorialKey} from '../lib/studio-tutorial';
const out='artifacts/design-transfer';

test('printing reference and textured model round-trip editable upper/lower artwork into an independent workspace',async({page,browser})=>{
 test.setTimeout(240000);await mkdir(out,{recursive:true});
 const png=await sharp(Buffer.from('<svg width="128" height="128"><rect width="128" height="128" fill="#ffda38"/><circle cx="64" cy="64" r="40" fill="#172c3a"/></svg>')).png().toBuffer();
 const cropped=await sharp(png).composite([{input:Buffer.from('<svg width="128" height="128"><circle cx="64" cy="64" r="63" fill="white"/></svg>'),blend:'dest-in'}]).png().toBuffer(),url=`data:image/png;base64,${cropped.toString('base64')}`,originalUrl=`data:image/png;base64,${png.toString('base64')}`;
 const main=createStudioDocument();main.name='Export Kit';main.baseColor='#bf3049';const source=crypto.randomUUID();
 main.sources=[{id:source,name:'Team emblem',url,originalUrl,width:128,height:128,provenance:'uploaded',crop:{...initialCrop,shape:'circle'}}];
 main.layers=[{id:crypto.randomUUID(),name:'Team emblem',purpose:'overlay',type:'image',sourceId:source,text:'',color:'#ffffff',panel:'front',x:.5,y:.32,widthCm:13,heightCm:13,rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'},
 {id:crypto.randomUUID(),name:'Back lettering',purpose:'overlay',type:'text',text:'TEAM 27',color:'#ffffff',panel:'back',x:.5,y:.3,widthCm:26,heightCm:9,rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'}];
 const lower=createStudioDocument('Shorts');lower.name='Shared Shorts';lower.baseColor='#1f6f5f';lower.layers=[{id:crypto.randomUUID(),name:'Leg number',type:'text',purpose:'overlay',text:'12',color:'#ffda38',panel:'front',x:.7,y:.5,widthCm:10,heightCm:12,rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'}];
 await page.goto('/designs/studio');await page.getByLabel('Import design model from Studio home').setInputFiles({name:'kit.studio.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:studioTransferFormat,version:1,documents:[main,lower]}))});
 await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue(main.name,{timeout:45000});await expect(page.getByRole('button',{name:'Edit shorts',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Export design',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Export design',exact:true});
 await dialog.getByLabel('Printing department notes').fill('Confirm emblem placement, TEAM 27 and leg number 12.');
 const referenceEvent=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download reference image',exact:true}).click();const reference=await referenceEvent;await reference.saveAs(`${out}/kit-reference.png`);
 const meta=await sharp(`${out}/kit-reference.png`).metadata();expect([meta.width,meta.height]).toEqual([3000,2100]);
 const referenceStats=await sharp(`${out}/kit-reference.png`).extract({left:60,top:270,width:920,height:1280}).stats();expect(referenceStats.channels.some(c=>c.stdev>30)).toBe(true);
 await dialog.getByLabel('Export type').selectOption('model');const modelEvent=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download Studio model',exact:true}).click();const model=await modelEvent;await model.saveAs(`${out}/kit.glb`);
 const bytes=await readFile(`${out}/kit.glb`),buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),shared=parseStudioModelGlb(buffer);
 expect(shared.documents).toEqual([main,lower]);expect(bytes.length).toBeGreaterThan(10000);
 const jsonLength=new DataView(buffer).getUint32(12,true),gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLength)).trim());
 expect(gltf.meshes.length).toBeGreaterThanOrEqual(2);expect(gltf.textures.length).toBeGreaterThanOrEqual(2);expect(gltf.images.every((i:{bufferView?:number;uri?:string})=>typeof i.bufferView==='number'&&!i.uri)).toBe(true);
 const binaryStart=20+jsonLength+8;
 const fabricImages=new Set<number>(gltf.materials.filter((m:{name:string})=>m.name.startsWith('Fabric_')).map((m:{pbrMetallicRoughness:{baseColorTexture:{index:number}}})=>gltf.textures[m.pbrMetallicRoughness.baseColorTexture.index].source));expect(fabricImages.size).toBeGreaterThanOrEqual(2);
 for(const index of fabricImages){const image=gltf.images[index],view=gltf.bufferViews[image.bufferView],imageMeta=await sharp(bytes.subarray(binaryStart+(view.byteOffset||0),binaryStart+(view.byteOffset||0)+view.byteLength)).metadata();expect([imageMeta.width,imageMeta.height]).toEqual([2048,2048]);}
 await dialog.getByRole('button',{name:'Close Export design',exact:true}).click();
 const recipient=await browser.newContext({viewport:{width:390,height:844}});try{
  await recipient.addInitScript(key=>localStorage.setItem(key,'seen'),studioTutorialKey('demo-owner'));
  let privateReads=0;await recipient.route('**/api/studio/assets/**',route=>{privateReads++;return route.abort();});
  const other=await recipient.newPage();await other.goto('http://localhost:3000/designs/studio');await other.getByLabel('Import design model from Studio home').setInputFiles(`${out}/kit.glb`);
  await expect(other.getByLabel('Studio design name',{exact:true})).toHaveValue(main.name,{timeout:45000});await expect(other.getByRole('button',{name:'Edit shorts',exact:true})).toBeVisible();
  await other.getByLabel('Studio design name',{exact:true}).fill('Recipient upper');await other.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(other.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible({timeout:60000});
  await other.getByRole('button',{name:'Edit shorts',exact:true}).click();await expect(other.getByLabel('Studio design name',{exact:true})).toHaveValue(lower.name);await other.getByLabel('Studio design name',{exact:true}).fill('Recipient shorts');
  await other.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(other.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible({timeout:60000});
  await other.getByRole('button',{name:'Export design',exact:true}).click();const lowerExport=other.getByRole('dialog',{name:'Export design',exact:true});await lowerExport.getByLabel('Export type').selectOption('model');await lowerExport.getByRole('checkbox',{name:'Include the selected upper and lower garments'}).uncheck();
  const lowerEvent=other.waitForEvent('download');await lowerExport.getByRole('button',{name:'Download Studio model'}).click();await (await lowerEvent).saveAs(`${out}/shorts-only.glb`);
  const lowerBytes=await readFile(`${out}/shorts-only.glb`),onlyLower=parseStudioModelGlb(lowerBytes.buffer.slice(lowerBytes.byteOffset,lowerBytes.byteOffset+lowerBytes.byteLength));expect(onlyLower.documents.length).toBe(1);expect(onlyLower.documents[0].category).toBe('Shorts');await lowerExport.getByRole('button',{name:'Close Export design'}).click();
  const saved=await other.evaluate(()=>new Promise<{name:string;owner_id:string;status:string;document:typeof main}[]>((resolve,reject)=>{const r=indexedDB.open('salapang-studio-v1');r.onsuccess=()=>{const db=r.result,all=db.transaction('drafts').objectStore('drafts').getAll();all.onsuccess=()=>{db.close();resolve(all.result.filter((d:{id:string;name:string})=>!d.id.startsWith('recovery-')&&d.name.startsWith('Recipient')));};all.onerror=()=>reject(all.error);};}));
  expect(saved.length).toBe(2);expect(saved.every(d=>d.owner_id==='demo-owner'&&d.status==='draft')).toBe(true);expect(saved.find(d=>d.name==='Recipient upper')!.document.layers).toEqual(main.layers);expect(saved.find(d=>d.name==='Recipient upper')!.document.sources).toEqual(main.sources);expect(saved.find(d=>d.name==='Recipient shorts')!.document.layers).toEqual(lower.layers);expect(privateReads).toBe(0);
  await other.getByRole('button',{name:'Edit upper',exact:true}).click();await expect(other.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false',{timeout:45000});
  await expect(other.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false',{timeout:45000});
  await other.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await other.locator('.studio-3d canvas').screenshot({path:`${out}/recipient-preview.png`});const previewStats=await sharp(`${out}/recipient-preview.png`).stats();expect(previewStats.channels.some(c=>c.stdev>15)).toBe(true);
  await other.screenshot({path:`${out}/recipient-mobile.png`,fullPage:true});
  await other.getByLabel('Import Studio model',{exact:true}).setInputFiles({name:'invalid.glb',mimeType:'model/gltf-binary',buffer:Buffer.from('not a model')});await expect(other.getByRole('alert').filter({hasText:'not a valid Studio'})).toBeVisible();await expect(other.getByLabel('Studio design name',{exact:true})).toHaveValue('Recipient upper');
 }finally{await recipient.close();}
 await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue(main.name);
});

for(const category of ['Dress','Pants'] as const)test(`${category} model imports in the editor with its fit intact and protects unsaved work`,async({page})=>{
 test.setTimeout(150000);await mkdir(out,{recursive:true});
 const doc=createStudioDocument(category);doc.name=`Shared ${category}`;doc.sex='female';doc.size='XL';doc.baseColor='#6b4aa5';if(category==='Dress')doc.dressStyle='midi';
 await page.goto('/designs/studio');await page.getByLabel('Import design model from Studio home').setInputFiles({name:'garment.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
 await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue(doc.name,{timeout:45000});await page.getByRole('button',{name:'Export design',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Export design',exact:true});await dialog.getByLabel('Export type').selectOption('model');
 const event=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download Studio model'}).click();const download=await event;const path=`${out}/${category.toLowerCase()}.glb`;await download.saveAs(path);await dialog.getByRole('button',{name:'Close Export design'}).click();
 const data=await readFile(path),transfer=parseStudioModelGlb(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));expect(transfer.documents).toEqual([doc]);
 await page.getByLabel('Studio design name',{exact:true}).fill('Keep this unsaved artwork');await page.getByLabel('Import Studio model',{exact:true}).setInputFiles(path);
 const confirmation=page.getByRole('dialog',{name:'Keep your changes?',exact:true});await confirmation.getByRole('button',{name:'Keep editing',exact:true}).click();await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue('Keep this unsaved artwork');
 await page.getByLabel('Import Studio model',{exact:true}).setInputFiles(path);await confirmation.getByRole('button',{name:'Save and continue',exact:true}).click();
 await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue(doc.name,{timeout:60000});await expect(page.getByRole('button',{name:'Edit shorts',exact:true})).toHaveCount(0);
 await expect(page.getByLabel('Studio fit',{exact:true})).toHaveValue('female');await expect(page.getByLabel('Studio size',{exact:true})).toHaveValue('XL');if(category==='Dress')await expect(page.getByLabel('Dress style',{exact:true})).toHaveValue('midi');
 await page.getByRole('button',{name:'Export design',exact:true}).click();const reference=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download reference image'}).click();await (await reference).saveAs(`${out}/${category.toLowerCase()}-reference.png`);
});
