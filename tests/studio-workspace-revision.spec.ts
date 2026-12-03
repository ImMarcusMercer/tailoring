import {test,expect} from './studio-test';
import {mkdir} from 'node:fs/promises';
import {createStudioDocument,type StudioDocument} from '../lib/studio-document';
import {panelRect,panelCentimeters} from '../lib/studio-compositor';

const output='artifacts/studio-workspace-revision';
test('an unavailable saved design leaves existing browser work intact',async({page})=>{
  await page.goto('/designs/studio/editor');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await page.getByLabel('Studio design name').fill('Keep this browser work');
  await expect(page.getByLabel('Design save status')).toContainText('browser recovery ready');
  await page.goto(`/designs/studio/editor?draft=${crypto.randomUUID()}`);
  await expect(page.locator('.studio-app').getByRole('alert')).toContainText('unavailable or you do not have access');
  await expect(page.getByLabel('Studio design name')).toHaveCount(0);
  await page.getByRole('link',{name:'Back to Design Studio',exact:true}).click();
  await expect(page.getByRole('region',{name:'Browser drafts'}).getByText('Keep this browser work',{exact:true})).toBeVisible();
});
for(const width of [1440,390])test(`Studio home opens owned designs, recent work and new designs at ${width}px`,async({page})=>{
  test.setTimeout(120000);await mkdir(output,{recursive:true});
  await page.setViewportSize({width,height:width===390?844:1000});
  await page.goto('/designs/studio');
  await expect(page.getByRole('heading',{name:'Design Studio',exact:true})).toBeVisible();
  await expect(page.getByLabel('Studio design name')).toHaveCount(0);
  await page.getByRole('link',{name:'New design',exact:true}).click();
  await expect(page.getByLabel('Studio design name')).toHaveValue('Untitled design');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await page.getByLabel('Studio design name').fill('My saved jersey');
  await page.getByRole('button',{name:'Text tool',exact:true}).click();
  await page.getByRole('button',{name:'Add text / number',exact:true}).click();
  await page.getByLabel('Layer text',{exact:true}).fill('HOME 42');
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  await page.getByRole('link',{name:'Studio home',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Design Studio',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'My designs',exact:true}).click();
  await page.getByLabel('Search my designs').fill('saved jersey');
  const design=page.locator('.studio-home-design');await expect(design).toHaveCount(1);
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`${output}/home-${width}.png`,fullPage:true});
  await design.getByRole('link',{name:'Open design',exact:true}).click();
  await expect(page.getByLabel('Studio design name')).toHaveValue('My saved jersey');
  await page.getByRole('button',{name:'Show layers',exact:true}).click();
  await expect(page.locator('.studio-layer-row')).toHaveCount(1);
  await page.getByLabel('Studio design name').fill('Unsaved recent work');
  await page.getByRole('link',{name:'Studio home',exact:true}).click();
  await page.getByRole('button',{name:'Continue without saving',exact:true}).click();
  const recovery=page.getByRole('region',{name:'Browser drafts'});
  await expect(recovery.getByText('Unsaved recent work',{exact:true})).toBeVisible();
  await recovery.getByRole('link').first().click();
  await expect(page.getByLabel('Studio design name')).toHaveValue('Unsaved recent work');
  await page.getByRole('link',{name:'Studio home',exact:true}).click();
  await page.getByRole('button',{name:'Continue without saving',exact:true}).click();
  await page.getByRole('link',{name:'New design',exact:true}).click();
  await expect(page.getByLabel('Studio design name')).toHaveValue('Untitled design');
  await page.getByRole('link',{name:'Studio home',exact:true}).click();
  const archived=page.getByRole('region',{name:'Browser drafts'}).getByRole('link').filter({hasText:'Unsaved recent work'});
  await expect(archived).toHaveCount(1);
  await archived.click();
  await expect(page.getByLabel('Studio design name')).toHaveValue('Unsaved recent work');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('width and height handles resize independently, including rotated artwork and Undo',async({page})=>{
  test.setTimeout(90000);await mkdir(output,{recursive:true});
  await page.setViewportSize({width:1440,height:1000});
  const doc=createStudioDocument('Sleeveless Jersey');
  doc.name='Resize independent axes';doc.layers=[{id:crypto.randomUUID(),name:'Rectangle',type:'shape',shape:'rectangle',purpose:'overlay',panel:'front',text:'',color:'#ee784f',x:.5,y:.5,widthCm:15,heightCm:20,rotation:30,opacity:1,visible:true,locked:false,fit:'stretch',font:'Noto Sans'}];
  await page.goto('/designs/studio/editor');
  await page.getByRole('button',{name:'More design actions',exact:true}).click();
  await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();
  await page.getByLabel('Import design package',{exact:true}).setInputFiles({name:'resize.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(doc))});
  await page.getByRole('button',{name:'Show layers',exact:true}).click();
  await page.locator('.studio-layer-row').first().getByRole('button').first().click();
  await page.locator('.su-inspector').getByRole('button',{name:'Edit',exact:true}).click();
  await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();
  if(await page.getByRole('button',{name:'Close tool panel',exact:true}).isVisible())await page.getByRole('button',{name:'Close tool panel',exact:true}).click();
  await page.getByRole('button',{name:'2D Layout',exact:true}).click();
  const canvas=page.getByLabel('2D garment panel workspace',{exact:true});
  await expect(canvas).toHaveAttribute('aria-busy','false');
  const outside=await canvas.evaluate(async(canvas,rect)=>{
    const image=new Image();image.src='/assets/3d/studio/sleeveless-jersey/boundaries/male_M-mask.png';await image.decode();
    const mask=document.createElement('canvas');mask.width=mask.height=1024;const ctx=mask.getContext('2d')!;ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,1024,1024).data;
    const span=Math.max(rect[2],rect[3])*1.16,left=rect[0]+rect[2]/2-span/2,top=rect[1]+rect[3]/2-span/2;
    for(let y=Math.ceil(rect[1]*1024)+10;y<(rect[1]+rect[3])*1024-10;y+=5)for(let x=Math.ceil(rect[0]*1024)+10;x<(rect[0]+rect[2])*1024-10;x+=5){
      if(data[(y*1024+x)*4+3]===0 && data[((y+6)*1024+x)*4+3]===0 && data[((y-6)*1024+x)*4+3]===0){
        const px=Math.round((x/1024-left)/span*1024),py=Math.round((y/1024-top)/span*1024);
        return Array.from((canvas as HTMLCanvasElement).getContext('2d')!.getImageData(px,py,1,1).data);
      }
    }
    return null;
  },panelRect(doc.category,'front'));
  expect(outside).toEqual([237,242,242,255]);
  const read=async()=>{
    await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
    await expect(page.getByLabel('Design save status')).toContainText('Saved');
    return page.evaluate(()=>new Promise<StudioDocument>((resolve,reject)=>{const request=indexedDB.open('salapang-studio-v1');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,read=db.transaction('drafts').objectStore('drafts').getAll();read.onsuccess=()=>{const row=read.result.find(d=>d.name==='Resize independent axes'&&!d.id.startsWith('recovery-'));db.close();resolve(row.document);};};}));
  };
  const resize=async(doc:StudioDocument,axis:'width'|'height',factor:number)=>{
    const layer=doc.layers[0],r=panelRect(doc.category,'front'),[pw,ph]=panelCentimeters(doc,'front'),span=Math.max(r[2],r[3])*1.16,left=r[0]+r[2]/2-span/2,top=r[1]+r[3]/2-span/2,a=layer.rotation*Math.PI/180;
    const dx=axis==='width'?layer.widthCm/pw*r[2]/2:0,dy=axis==='height'?layer.heightCm/ph*r[3]/2:0;
    const b=(await canvas.boundingBox())!,point=(factor:number)=>({x:b.x+(r[0]+layer.x*r[2]+(dx*Math.cos(a)-dy*Math.sin(a))*factor-left)/span*b.width,y:b.y+(r[1]+layer.y*r[3]+(dx*Math.sin(a)+dy*Math.cos(a))*factor-top)/span*b.height});
    const from=point(1),to=point(factor);await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps:5});await page.mouse.up();
  };
  await resize(doc,'width',1.35);const wider=await read();
  expect(wider.layers[0].widthCm).toBeCloseTo(20.25,1);expect(wider.layers[0].heightCm).toBe(20);
  await resize(wider,'height',1.2);const taller=await read();
  expect(taller.layers[0].heightCm).toBeCloseTo(24,1);expect(taller.layers[0].widthCm).toBeCloseTo(20.25,1);
  await page.screenshot({path:`${output}/outline-and-handles.png`});
  await page.getByRole('button',{name:'Undo',exact:true}).click();const undone=await read();
  expect(undone.layers[0].heightCm).toBe(20);expect(undone.layers[0].widthCm).toBeCloseTo(20.25,1);
});
