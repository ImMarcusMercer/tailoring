import { test, expect, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { panelCentimeters, panelRect } from '../lib/studio-compositor';
import type { StudioDocument } from '../lib/studio-document';
const out = 'artifacts/studio-ui/after', fixtures = 'artifacts/design-studio/fixtures';
async function start(page: Page) { await page.goto('/designs/studio'); await page.getByRole('button',{name:'Start customizing',exact:true}).click(); }
async function tools(page: Page) { await page.getByRole('button',{name:'More design actions',exact:true}).click(); await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click(); }

test('beginner creates a cropped chest logo, changes color, adds text, saves and submits without Advanced', async ({page}) => {
    test.setTimeout(100000); await mkdir(out,{recursive:true}); await start(page);
    await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
    await expect(page.getByRole('button',{name:'Male',exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:'Logos tool',exact:true}).click();
    await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/emblem.jpg');
    await expect(page.locator('.su-inspector')).toBeFocused();
    await expect(page.getByLabel('Width (cm)',{exact:true})).toHaveValue('8');
    await expect(page.getByLabel('Horizontal position (0–1)',{exact:true})).not.toBeVisible();
    await page.getByRole('button',{name:'Crop / remove background',exact:true}).click();
    const crop=page.getByRole('dialog',{name:'Prepare logo'}); await crop.getByLabel('Crop shape',{exact:true}).selectOption('circle');
    await expect(crop.getByText(/For simple round or square logos/)).toBeVisible();
    await expect(crop.getByAltText('Processed logo with alpha mask')).toBeVisible();
    await crop.screenshot({path:out+'/logo-crop-desktop.png'});
    await crop.getByRole('button',{name:'Apply crop',exact:true}).click();
    await page.getByRole('button',{name:'Design tool',exact:true}).click();
    await page.getByRole('button',{name:'Fabric color #1f6f5f',exact:true}).click();
    await page.getByRole('button',{name:'Text tool',exact:true}).click(); await page.getByRole('button',{name:'Add text / number',exact:true}).click();
    await page.getByLabel('Layer text',{exact:true}).fill('SALAPANG 27'); await page.getByLabel('Placement preset',{exact:true}).selectOption('back');
    await page.getByLabel('Studio design name',{exact:true}).fill('Beginner studio check');
    await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
    await expect(page.getByRole('status').filter({hasText:/Revision 1 saved/})).toBeVisible();
    await expect(page.getByLabel('Design save status',{exact:true})).toContainText('Saved');
    if(await page.getByRole('button',{name:'Close tool panel',exact:true}).isVisible())await page.getByRole('button',{name:'Close tool panel',exact:true}).click(); await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();
    await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:out+'/beginner-editor-desktop.png'});
    await page.getByRole('button',{name:'Review',exact:true}).click(); await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:out+'/review-desktop.png'});
    await page.getByRole('button',{name:'Submit for review',exact:true}).click(); await expect(page.getByRole('status').filter({hasText:'submitted.'})).toBeVisible();
});

for (const [width,height] of [[1440,900],[1280,720],[768,1024],[390,844]]) test(`responsive entry, editor, 2D, inspector and review at ${width}`,async({page})=>{
    test.setTimeout(80000); await mkdir(out,{recursive:true}); await page.setViewportSize({width,height}); await page.goto('/designs/studio');
    await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
    await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/entry-${width}.png`}); await page.getByRole('button',{name:'Start customizing',exact:true}).click();
    await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/editor-${width}.png`}); await page.getByRole('button',{name:'Logos tool',exact:true}).click(); await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');
    await expect(page.getByLabel('Width (cm)',{exact:true})).toBeVisible(); await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/inspector-${width}.png`});
    await page.getByRole('button',{name:'Crop / remove background',exact:true}).click(); await page.getByRole('dialog',{name:'Prepare logo'}).screenshot({path:`${out}/crop-${width}.png`}); await page.getByRole('button',{name:'Cancel',exact:true}).click();
    await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click(); if(await page.getByRole('button',{name:'Close tool panel',exact:true}).isVisible())await page.getByRole('button',{name:'Close tool panel',exact:true}).click();
    await page.getByRole('button',{name:'2D Layout',exact:true}).click(); await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/layout-${width}.png`});
    await tools(page); await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/advanced-${width}.png`}); if(await page.getByRole('button',{name:'Close tool panel',exact:true}).isVisible())await page.getByRole('button',{name:'Close tool panel',exact:true}).click();
    await page.getByRole('button',{name:'3D Preview',exact:true}).click(); await page.getByRole('button',{name:'Review',exact:true}).click(); await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false'); await page.screenshot({path:`${out}/review-${width}.png`});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const header=await page.locator('.su-header').boundingBox(), workspace=await page.getByRole('region',{name:'Garment workspace'}).boundingBox(); expect(workspace!.y).toBeGreaterThan(header!.y+header!.height);
});

test('base replacement keeps overlays and originals; undo, templates, export/import and unsaved navigation work',async({page})=>{
    test.setTimeout(100000); await start(page); await page.getByRole('button',{name:'Design tool',exact:true}).click(); await page.getByRole('button',{name:'Upload clothing images',exact:true}).click();
    await page.getByLabel('Upload front design',{exact:true}).setInputFiles(fixtures+'/emblem.jpg');
    await page.getByLabel('Upload back design',{exact:true}).setInputFiles(fixtures+'/crest.png');
    await page.getByRole('button',{name:'Logos tool',exact:true}).click(); await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');
    await page.getByRole('button',{name:'Design tool',exact:true}).click(); await page.getByRole('button',{name:'Choose color or pattern',exact:true}).click();
    await page.getByRole('dialog',{name:'Change the base design?'}).getByRole('button',{name:'Replace base artwork',exact:true}).click();
    await page.getByLabel('Upload base artwork',{exact:true}).setInputFiles(fixtures+'/tile.png');
    await page.getByRole('button',{name:'Show layers',exact:true}).click(); await expect(page.locator('.studio-layer-row')).toHaveCount(1);
    await page.getByRole('button',{name:'Undo',exact:true}).click(); await page.getByRole('button',{name:'Undo',exact:true}).click(); await expect(page.locator('.studio-layer-row')).toHaveCount(3);
    await page.getByRole('button',{name:'Redo',exact:true}).click(); await expect(page.locator('.studio-layer-row')).toHaveCount(1);
    await tools(page); const pending=page.waitForEvent('download'); await page.getByRole('button',{name:'Export editable package',exact:true}).click(); const downloaded=await pending, path=(await downloaded.path())!;
    const doc=JSON.parse(await readFile(path,'utf8')); expect(doc.sources).toHaveLength(3); expect(doc.layers).toHaveLength(1); expect(doc.layers[0].purpose).toBe('overlay');
    await page.getByRole('link',{name:'Designs',exact:true}).click(); await expect(page.getByRole('dialog',{name:'Keep your changes?'})).toBeVisible(); await page.getByRole('button',{name:'Keep editing',exact:true}).click();
    await page.getByLabel('Import design package',{exact:true}).setInputFiles(path); await page.getByRole('button',{name:'Continue without saving',exact:true}).click();
    await expect(page.getByRole('status').filter({hasText:'Package imported'})).toBeVisible();
    const pendingPng=page.waitForEvent('download'); await page.getByRole('button',{name:'Export clean PNG',exact:true}).click(); const png=await pendingPng; expect((await sharp((await png.path())!).metadata()).width).toBe(2048);
});

test('numeric editing preserves precision, rejects invalid sizes, supports 2D handles and keyboard placement',async({page})=>{
    await start(page); await page.getByRole('button',{name:'Logos tool',exact:true}).click(); await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');
    const width=page.getByLabel('Width (cm)',{exact:true}); await width.fill('-3'); await width.blur(); await expect(width).toHaveValue('8');
    await width.fill('7.123456'); await width.blur(); await expect(width).toHaveValue('7.12');
    await page.getByLabel('Studio fit',{exact:true}).selectOption('female'); await page.getByLabel('Studio size',{exact:true}).selectOption('XS'); await expect(width).toHaveValue('7.12');
    await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click(); if(await page.getByRole('button',{name:'Close tool panel',exact:true}).isVisible())await page.getByRole('button',{name:'Close tool panel',exact:true}).click(); await page.getByRole('button',{name:'2D Layout',exact:true}).click();
    const canvas=page.getByLabel('2D garment panel workspace',{exact:true}); await canvas.focus(); await page.keyboard.press('ArrowRight');
    await tools(page); await expect(page.getByLabel('Horizontal position (0–1)',{exact:true})).toHaveValue('0.73');
    const pending=page.waitForEvent('download'); await page.getByRole('button',{name:'Export editable package',exact:true}).click(); const result=await pending; const doc=JSON.parse(await readFile((await result.path())!,'utf8')); expect(doc.layers[0].widthCm).toBe(7.123456);
    await mkdir(out,{recursive:true}); await writeFile(out+'/precision-document.json',JSON.stringify(doc));
});

test('2D resize/rotation handles work and camera stays stable across artwork edits and view switches',async({page})=>{
    test.setTimeout(80000);const meshes:string[]=[];page.on('response',r=>{if(r.url().endsWith('.glb'))meshes.push(r.url());});await start(page);await page.getByRole('button',{name:'Logos tool',exact:true}).click();await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');
    await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
    const inspect=()=>page.evaluate(()=>new Promise<{camera:number[];target:number[]}>(resolve=>{window.addEventListener('salapang-preview-metrics',e=>resolve((e as CustomEvent).detail),{once:true});window.dispatchEvent(new Event('salapang-preview-inspect'));}));
    await page.getByRole('button',{name:'Back',exact:true}).click();const before=await inspect(),loaded=meshes.length;await page.getByRole('button',{name:'Text tool',exact:true}).click();await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('CAMERA TEST');await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');
    await page.getByRole('button',{name:'2D Layout',exact:true}).click();await page.getByRole('button',{name:'3D Preview',exact:true}).click();expect((await inspect()).camera).toEqual(before.camera);expect(meshes.length).toBe(loaded);
    await tools(page);const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export editable package',exact:true}).click();const file=await pending,doc=JSON.parse(await readFile((await file.path())!,'utf8')) as StudioDocument;const layer=doc.layers.at(-1)!;
    await page.getByRole('button',{name:'Close tool panel',exact:true}).click();await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await page.getByRole('button',{name:'2D Layout',exact:true}).click();const canvas=page.getByLabel('2D garment panel workspace',{exact:true}),r=panelRect(doc.category,layer.panel),[pw,ph]=panelCentimeters(doc,layer.panel),span=Math.max(r[2],r[3])*1.16,left=r[0]+r[2]/2-span/2,top=r[1]+r[3]/2-span/2;
    const b=(await canvas.boundingBox())!,point=(u:number,v:number)=>({x:b.x+(u-left)/span*b.width,y:b.y+(v-top)/span*b.height}),corner=point(r[0]+(layer.x+layer.widthCm/pw/2)*r[2],r[1]+(layer.y+layer.heightCm/ph/2)*r[3]);await page.mouse.move(corner.x,corner.y);await page.mouse.down();await page.mouse.move(corner.x+25,corner.y+25,{steps:5});await page.mouse.up();await page.getByRole('button',{name:'Edit selected artwork',exact:true}).click();const width=Number(await page.getByLabel('Width (cm)',{exact:true}).inputValue()),height=Number(await page.getByLabel('Height (cm)',{exact:true}).inputValue());expect(width).toBeGreaterThan(layer.widthCm);
    await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();const c=(await canvas.boundingBox())!,convert=(u:number,v:number)=>({x:c.x+(u-left)/span*c.width,y:c.y+(v-top)/span*c.height}),handle=convert(r[0]+layer.x*r[2],r[1]+(layer.y-height/ph/2)*r[3]-span*.045),target=convert(r[0]+(layer.x+width/pw/2)*r[2]+span*.045,r[1]+layer.y*r[3]);await page.mouse.move(handle.x,handle.y);await page.mouse.down();await page.mouse.move(target.x,target.y,{steps:5});await page.mouse.up();await page.getByRole('button',{name:'Edit selected artwork',exact:true}).click();expect(Number(await page.getByLabel('Rotation (degrees)',{exact:true}).inputValue())).toBeGreaterThan(60);
});

test('phone touch placement returns to orbit and has accessible editing and review controls',async({browser,baseURL})=>{
    test.setTimeout(80000);const context=await browser.newContext({baseURL,viewport:{width:390,height:844},isMobile:true,hasTouch:true});const page=await context.newPage();try{await start(page);await page.getByRole('button',{name:'Logos tool',exact:true}).tap();await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');await page.getByRole('button',{name:'Close artwork inspector',exact:true}).tap();await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');await page.getByRole('button',{name:'Place on clothing',exact:true}).tap();const b=(await page.locator('.studio-3d canvas').boundingBox())!;await page.touchscreen.tap(b.x+b.width*.5,b.y+b.height*.45);await expect(page.getByRole('status').filter({hasText:'Artwork placed.'})).toBeVisible();await expect(page.getByRole('button',{name:'Place on clothing',exact:true})).toBeVisible();await page.getByRole('button',{name:'Edit selected artwork',exact:true}).tap();await expect(page.getByLabel('Width (cm)',{exact:true})).toHaveValue('8');await page.getByRole('button',{name:'Close artwork inspector',exact:true}).tap();await page.locator('.su-header').getByRole('button',{name:'Review',exact:true}).tap();await expect(page.getByRole('button',{name:'Submit for review',exact:true})).toBeVisible();await page.screenshot({path:out+'/touch-review-390.png'});}finally{await context.close();}
});

test('a full pattern, circular logo and text render together and export without editing guides',async({page})=>{
    test.setTimeout(90000);await page.setViewportSize({width:1440,height:900});await start(page);await page.getByRole('button',{name:'Design tool',exact:true}).click();await page.getByLabel('Upload base artwork',{exact:true}).setInputFiles(fixtures+'/tile.png');await page.getByLabel('Repeat size (cm)',{exact:true}).fill('12');await page.getByRole('button',{name:'Logos tool',exact:true}).click();await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/emblem.jpg');await page.getByRole('button',{name:'Crop / remove background',exact:true}).click();await page.getByLabel('Crop shape',{exact:true}).selectOption('circle');await page.getByRole('button',{name:'Apply crop',exact:true}).click();await page.getByLabel('Layer name',{exact:true}).fill('Club emblem');await page.getByRole('button',{name:'Text tool',exact:true}).click();await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('SALAPANG');await page.getByLabel('Placement preset',{exact:true}).selectOption('center');await page.getByLabel('Width (cm)',{exact:true}).fill('18');await tools(page);await page.getByLabel('Vertical position (0–1)',{exact:true}).fill('.58');await page.getByLabel('Studio design name',{exact:true}).fill('Salapang club jersey');
    const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export clean PNG',exact:true}).click();const file=await pending;await file.saveAs(out+'/presentation-clean.png');expect((await sharp((await file.path())!).metadata()).width).toBe(2048);await page.getByRole('button',{name:'Close tool panel',exact:true}).click();await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');await page.screenshot({path:out+'/pattern-logo-text-desktop.png'});await page.getByRole('button',{name:'Back',exact:true}).click();await page.screenshot({path:out+'/pattern-back-desktop.png'});await page.getByRole('button',{name:'Front',exact:true}).click();await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/pattern-logo-text-phone.png'});
});

test('failed save keeps edits and reports unsaved status; retry and safe navigation succeed',async({page})=>{
    await start(page);await page.getByRole('button',{name:'Text tool',exact:true}).click();await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('KEEP MY EDITS');
    await page.evaluate(()=>{const original=indexedDB.open;Object.defineProperty(window,'__studioRestore',{value:()=>{indexedDB.open=original;}});indexedDB.open=(()=>{throw new Error('Storage unavailable for test');}) as typeof indexedDB.open;});
    await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:/Storage unavailable|Browser recovery/})).toBeVisible();await expect(page.getByLabel('Layer text',{exact:true})).toHaveValue('KEEP MY EDITS');await expect(page.getByLabel('Design save status',{exact:true})).toContainText('Unsaved');
    await page.evaluate(()=>(window as unknown as {__studioRestore:()=>void}).__studioRestore());await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();await page.getByRole('link',{name:'Designs',exact:true}).click();await expect(page).toHaveURL(/\/designs$/);
});

test('clothing families resolve real fitted pants, show the logo on a leg and protect incompatible template changes',async({page})=>{
    test.setTimeout(90000);await page.goto('/designs/studio');const pants=page.waitForResponse(r=>r.url().endsWith('garment_pants_male_M.glb'));await page.getByLabel('Studio garment',{exact:true}).selectOption('Pants');expect((await pants).ok()).toBe(true);await page.getByLabel('Studio fit',{exact:true}).selectOption('female');const fitted=page.waitForResponse(r=>r.url().endsWith('garment_pants_female_XXL.glb'));await page.getByLabel('Studio size',{exact:true}).selectOption('XXL');expect((await fitted).ok()).toBe(true);await expect(page.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false');await page.getByRole('button',{name:'Start customizing',exact:true}).click();await page.getByRole('button',{name:'Logos tool',exact:true}).click();await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');await expect(page.getByLabel('Width (cm)',{exact:true})).toHaveValue('8');await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');await mkdir(out,{recursive:true});const image=await page.locator('.studio-3d').screenshot({path:out+'/pants-female-XXL-logo.png'}),{data,info}=await sharp(image).ensureAlpha().raw().toBuffer({resolveWithObject:true});let red=0;for(let i=0;i<data.length;i+=info.channels)if(data[i]>120&&data[i]>data[i+1]*1.4&&data[i]>data[i+2]*1.4)red++;expect(red).toBeGreaterThan(20);
    await page.getByLabel('Studio design name',{exact:true}).fill('Pants family check');await page.getByLabel('Studio garment',{exact:true}).selectOption('Dress Shirt');const confirm=page.getByRole('dialog',{name:'Keep your changes?'});await expect(confirm).toBeVisible();await expect(page.getByLabel('Studio garment',{exact:true})).toHaveValue('Pants');await confirm.getByRole('button',{name:'Keep editing',exact:true}).click();await page.getByLabel('Studio garment',{exact:true}).selectOption('Dress Shirt');await confirm.getByRole('button',{name:'Save and continue',exact:true}).click();await expect(page.getByLabel('Studio garment',{exact:true})).toHaveValue('Dress Shirt');await expect(page.locator('.studio-app')).toHaveAttribute('data-stage','choose');await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');await page.screenshot({path:out+'/new-dress-shirt-template.png'});await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Saved designs',exact:true}).click();await expect(page.locator('.studio-draft-list article').filter({hasText:'Pants family check'})).toBeVisible();
});
