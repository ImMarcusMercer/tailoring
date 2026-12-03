import {test,expect,type Page} from './studio-test';
import {mkdir,readFile} from 'node:fs/promises';
import sharp from 'sharp';
import type {StudioDocument} from '../lib/studio-document';
import {panelCentimeters,panelRect} from '../lib/studio-compositor';
const out='artifacts/studio-presets';
async function start(page:Page){await page.goto('/designs/studio/editor');await page.getByRole('button',{name:'Start customizing',exact:true}).click();}
async function library(page:Page){await page.getByRole('button',{name:'Graphics tool',exact:true}).click();}
async function advanced(page:Page){await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();}
async function packageDoc(page:Page){await advanced(page);const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export editable package',exact:true}).click();const file=await pending;return JSON.parse(await readFile((await file.path())!,'utf8')) as StudioDocument;}
async function saved(page:Page,name:string){return page.evaluate(name=>new Promise<StudioDocument>((resolve,reject)=>{const open=indexedDB.open('salapang-studio-v1');open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result,req=db.transaction('drafts').objectStore('drafts').getAll();req.onsuccess=()=>{db.close();resolve(req.result.find(row=>row.name===name&&!row.id.startsWith('recovery-')).document);};};}),name);}

test('native circle has transparent corners, editable shape/color, and survives saving',async({page})=>{
  test.setTimeout(90000);await mkdir(out,{recursive:true});await start(page);await library(page);
  await page.getByLabel('Search premade artwork').fill('circle');await expect(page.locator('.su-preset-grid button')).toHaveCount(1);
  await page.getByRole('button',{name:'Add circle shape',exact:true}).click();await expect(page.getByLabel('Graphic shape')).toHaveValue('circle');
  await page.getByLabel('Studio design name').fill('Premade native graphic');
  const doc=await packageDoc(page);expect(doc.layers[0].shape).toBe('circle');expect(doc.sources).toHaveLength(0);
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export clean PNG',exact:true}).click();const file=await pending;
  await file.saveAs(out+'/native-circle.png');const {data,info}=await sharp((await file.path())!).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const layer=doc.layers[0],[pw,ph]=panelCentimeters(doc,'front'),[rx,ry,rw,rh]=panelRect(doc.category,'front');
  const pixel=(x:number,y:number)=>{const px=Math.round((rx+rw*x)*info.width),py=Math.round((ry+rh*y)*info.height),i=(py*info.width+px)*info.channels;return [...data.subarray(i,i+3)];};
  expect(pixel(layer.x,layer.y)).toEqual([31,111,95]);
  expect(pixel(layer.x-layer.widthCm/pw*.44,layer.y+layer.heightCm/ph*.44)).toEqual([229,237,242]);
  await page.getByLabel('Graphic shape').selectOption('star');await page.getByLabel('Layer color',{exact:true}).fill('#b93649');
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  const stored=await saved(page,'Premade native graphic');expect(stored.layers[0].shape).toBe('star');expect(stored.layers[0].color).toBe('#b93649');expect(stored.sources).toHaveLength(0);
  await page.reload();await page.getByRole('button',{name:'Show layers',exact:true}).click();await page.locator('.studio-layer-row').first().getByRole('button').first().click();await page.locator('.su-inspector').getByRole('button',{name:'Edit',exact:true}).click();
  await expect(page.getByLabel('Graphic shape')).toHaveValue('star');await expect(page.getByLabel('Layer color',{exact:true})).toHaveValue('#b93649');
});

test('patterns recolor without filling source capacity and preserve overlays and reused images',async({page})=>{
  test.setTimeout(90000);await start(page);await library(page);await page.getByRole('button',{name:'Patterns',exact:true}).click();
  await page.getByRole('button',{name:'Apply checkerboard pattern',exact:true}).click();
  for(const color of ['#b93649','#5483b3','#1f6f5f'])await page.getByLabel('Premade primary color').fill(color);
  await page.getByLabel('Studio design name').fill('Premade pattern check');
  let doc=await packageDoc(page);expect(doc.pattern.preset).toBe('checker');expect(doc.pattern.color).toBe('#1f6f5f');expect(doc.sources).toHaveLength(1);
  expect((await sharp(Buffer.from(doc.sources[0].url.split(',')[1],'base64')).metadata()).hasAlpha).toBe(true);
  const sourceId=doc.pattern.sourceId,original=doc.sources[0].url;
  await page.getByRole('button',{name:'Uploads tool',exact:true}).click();await page.getByRole('button',{name:'Add to clothing',exact:true}).click();
  await library(page);await page.getByRole('button',{name:'Patterns',exact:true}).click();await page.getByRole('button',{name:'Apply waves pattern',exact:true}).click();
  doc=await packageDoc(page);expect(doc.pattern.preset).toBe('waves');expect(doc.sources).toHaveLength(2);expect(doc.pattern.sourceId).not.toBe(sourceId);expect(doc.layers[0].sourceId).toBe(sourceId);expect(doc.sources.find(s=>s.id===sourceId)!.url).toBe(original);
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  await page.reload();await library(page);await page.getByRole('button',{name:'Patterns',exact:true}).click();await expect(page.getByRole('button',{name:'Apply waves pattern',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.su-workspace')).toHaveAttribute('aria-busy','false');await expect(page.locator('.garment-preview')).toHaveAttribute('aria-busy','false');
  await page.screenshot({path:out+'/patterns-desktop.png'});
});

test('replacing uploaded base art asks first, keeps originals and text, and supports Undo',async({page})=>{
  test.setTimeout(90000);await start(page);await page.getByRole('button',{name:'Design tool',exact:true}).click();await page.getByRole('button',{name:'Upload clothing images',exact:true}).click();
  await page.getByLabel('Upload front design',{exact:true}).setInputFiles('artifacts/design-studio/fixtures/emblem.jpg');
  await page.getByRole('button',{name:'Text tool',exact:true}).click();await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('KEEP LOGOS');
  const before=await packageDoc(page);await library(page);await page.getByRole('button',{name:'Patterns',exact:true}).click();await page.getByRole('button',{name:'Apply classic stripes pattern',exact:true}).click();
  const confirm=page.getByRole('dialog',{name:'Replace base artwork with a pattern?'});await expect(confirm).toBeVisible();await confirm.getByRole('button',{name:'Keep current design',exact:true}).click();
  await page.getByRole('button',{name:'Apply classic stripes pattern',exact:true}).click();await confirm.getByRole('button',{name:'Replace base with pattern',exact:true}).click();
  const after=await packageDoc(page);expect(after.mode).toBe('C');expect(after.layers).toHaveLength(1);expect(after.layers[0].text).toBe('KEEP LOGOS');expect(after.sources.find(s=>s.id===before.sources[0].id)!.originalUrl).toBe(before.sources[0].originalUrl);
  await page.getByRole('button',{name:'Undo',exact:true}).click();const restored=await packageDoc(page);expect(restored.mode).toBe('B');expect(restored.layers.map(l=>l.id)).toEqual(before.layers.map(l=>l.id));
});

test('editable layouts work on both sides and on the lower garment at phone width',async({page})=>{
  test.setTimeout(120000);await mkdir(out,{recursive:true});await page.setViewportSize({width:390,height:844});await start(page);await library(page);
  await page.getByRole('button',{name:'Design layouts',exact:true}).click();await page.getByLabel('Apply layout to front and back').check();await page.getByRole('button',{name:'Add racing stripes design',exact:true}).click();
  await page.getByLabel('Studio design name').fill('Premade upper layout');await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  const upper=await saved(page,'Premade upper layout');expect(upper.layers).toHaveLength(4);expect(new Set(upper.layers.map(l=>l.panel))).toEqual(new Set(['front','back']));
  await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await page.getByLabel('Preview lower garment').selectOption('Shorts');await page.getByRole('button',{name:'Edit shorts',exact:true}).click();
  await library(page);await page.getByRole('button',{name:'Design layouts',exact:true}).click();await page.getByLabel('Apply layout to front and back').check();await page.getByRole('button',{name:'Add double chevron design',exact:true}).click();
  await page.getByLabel('Studio design name').fill('Premade lower layout');await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  const lower=await saved(page,'Premade lower layout');expect(lower.layers).toHaveLength(4);expect(lower.layers.every(l=>l.shape==='chevron')).toBe(true);expect(lower.sources).toHaveLength(0);
  await page.getByRole('button',{name:'Close artwork inspector',exact:true}).click();await expect(page.locator('.su-workspace')).toHaveAttribute('aria-busy','false');await expect(page.locator('.garment-preview')).toHaveAttribute('aria-busy','false');await page.screenshot({path:out+'/lower-layout-phone.png'});
  await page.getByRole('button',{name:'Edit upper',exact:true}).click();await expect(page.getByLabel('Studio design name')).toHaveValue('Premade upper layout');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
