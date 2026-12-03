import {test,expect} from './studio-test';
import sharp from 'sharp';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createStudioDocument} from '../lib/studio-document';

for(const background of [true,false])test(`save uses ${background?'background worker':'cooperative fallback'} and preserves the exact artwork`,async({page})=>{
  test.setTimeout(120000);
  if(!background)await page.addInitScript(()=>Object.defineProperty(window,'Worker',{value:undefined,configurable:true}));
  await page.goto('/designs/studio/editor?new=1');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  const png=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><circle cx="64" cy="64" r="48" fill="#ee784f"/></svg>')).png().toBuffer(),id=crypto.randomUUID();
  const url=`data:image/png;base64,${png.toString('base64')}`,doc=createStudioDocument();doc.name='Save fidelity';
  doc.sources=[{id,name:'Circle',url,originalUrl:url,width:128,height:128,provenance:'uploaded'}];
  doc.layers=[{id:crypto.randomUUID(),name:'Warped circle',purpose:'overlay',type:'image',sourceId:id,text:'',color:'#ffffff',panel:'front',x:.5,y:.5,widthCm:16,heightCm:16,rotation:15,opacity:.8,visible:true,locked:false,fit:'contain',font:'Noto Sans',warp:[[0,0],[1,.1],[.9,1],[0,1]]},{id:crypto.randomUUID(),name:'Text',purpose:'overlay',type:'text',text:'TEST 27',color:'#1f6f5f',panel:'back',x:.5,y:.5,widthCm:25,heightCm:8,rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'}];
  await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();
  await page.getByLabel('Import design package',{exact:true}).setInputFiles({name:'save-fidelity.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
  await expect(page.getByRole('status').filter({hasText:'Package imported'})).toBeVisible();
  await page.locator('.su-workspace[aria-busy="false"]').waitFor();
  await page.evaluate(()=>{
    const state={allReads:0,frames:0,renders:[] as {engine:string;resolution:number}[],active:true};Object.assign(window,{__saveCheck:state});
    const original=IDBObjectStore.prototype.getAll;IDBObjectStore.prototype.getAll=function(...args:Parameters<typeof original>){state.allReads++;return original.apply(this,args);};
    const tick=()=>{state.frames++;if(state.active)requestAnimationFrame(tick);};requestAnimationFrame(tick);
    window.addEventListener('salapang-save-render',e=>state.renders.push((e as CustomEvent).detail));
  });
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible({timeout:60000});
  const data=await page.evaluate(()=>new Promise<{atlas:string;document:unknown;allReads:number;frames:number;engine:string}>((resolve,reject)=>{
    const state=(window as unknown as {__saveCheck:{active:boolean;allReads:number;frames:number;renders:{engine:string}[]}}).__saveCheck;state.active=false;
    const req=indexedDB.open('salapang-studio-v1');req.onerror=()=>reject(req.error);req.onsuccess=()=>{
      const db=req.result,read=db.transaction('drafts').objectStore('drafts').openCursor();read.onsuccess=()=>{const cursor=read.result;if(!cursor){db.close();reject(new Error('Missing saved draft'));return;}if(cursor.value.name==='Save fidelity'&&!cursor.value.id.startsWith('recovery-')){const row=cursor.value;db.close();resolve({atlas:row.atlasUrl,document:row.document,allReads:state.allReads,frames:state.frames,engine:state.renders.at(-1)!.engine});}else cursor.continue();};
    };
  }));
  expect(data.engine).toBe(background?'worker':'cooperative-main');expect(data.allReads).toBe(0);expect(data.frames).toBeGreaterThan(1);expect(data.document).toEqual(doc);
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export clean PNG',exact:true}).click();
  const file=await download,clean=await readFile((await file.path())!),saved=Buffer.from(data.atlas.split(',')[1],'base64');
  const a=await sharp(clean).ensureAlpha().raw().toBuffer({resolveWithObject:true}),b=await sharp(saved).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  expect(b.info.width).toBe(2048);expect(b.info.height).toBe(2048);expect(a.info).toEqual(b.info);
  let differences=0,max=0;for(let i=0;i<a.data.length;i++){const delta=Math.abs(a.data[i]-b.data[i]);if(delta>1)differences++;max=Math.max(max,delta);}
  expect(differences/a.data.length).toBeLessThan(.001);
  await mkdir('artifacts/save-performance',{recursive:true});await writeFile(`artifacts/save-performance/${background?'worker':'fallback'}-fidelity.json`,JSON.stringify({engine:data.engine,allDraftReads:data.allReads,frames:data.frames,pixelDifferenceRatio:differences/a.data.length,maxChannelDifference:max},null,2));
});
