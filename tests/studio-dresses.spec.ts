import {test,expect,type Page} from './studio-test';
import {mkdir,readFile} from 'node:fs/promises';
import sharp from 'sharp';
import {dressStyles} from '../lib/dress-styles';

const out='artifacts/dresses/browser';
async function ready(page:Page){
  await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');
  await expect(page.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false',{timeout:30000});
}
async function tool(page:Page,name:string){const button=page.getByRole('button',{name:`${name} tool`,exact:true});if(await button.getAttribute('aria-pressed')!=='true')await button.click();}
async function advanced(page:Page){await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();}
async function start(page:Page,style='shirt-dress'){
  await page.goto('/designs/studio/editor');
  await page.getByLabel('Studio garment',{exact:true}).selectOption('Dress');
  await page.getByLabel('Dress style',{exact:true}).selectOption(style);
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await ready(page);
}

test('all thirteen styles and six sizes resolve live models without exposing male fit',async({page})=>{
  test.setTimeout(180000);await mkdir(out,{recursive:true});const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/assets/3d/')&&r.status()>=400)errors.push(`${r.status()} ${r.url()}`);});
  await start(page);
  for(const style of dressStyles){
    await page.getByLabel('Dress style',{exact:true}).selectOption(style.id);await ready(page);
    if(['shirt-dress','maxi','sheath','empire-waist'].includes(style.id))await page.locator('.studio-3d').screenshot({path:`${out}/${style.id}-3d.png`});
  }
  for(const size of ['XS','S','M','L','XL','XXL']){await page.getByLabel('Studio size',{exact:true}).selectOption(size);await ready(page);}
  await expect(page.getByLabel('Studio fit',{exact:true})).toBeDisabled();await expect(page.getByLabel('Studio fit',{exact:true})).toHaveValue('female');
  expect(errors).toEqual([]);
});

for(const width of [1440,390])test(`dress setup, fitted outlines and responsive editing at ${width}px`,async({page})=>{
  test.setTimeout(90000);await mkdir(out,{recursive:true});await page.setViewportSize({width,height:width===390?844:1000});await start(page,'maxi');
  await page.screenshot({path:`${out}/editor-${width}.png`,fullPage:true});
  await page.getByRole('button',{name:'2D Layout',exact:true}).click();
  await expect(page.getByLabel('2D garment panel workspace')).toHaveAttribute('data-boundary-status','ready');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:`${out}/outlines-${width}.png`,fullPage:true});
});

for(const mode of ['A','B','C'] as const)test(`dress Mode ${mode}: real artwork, logo, text, export and saved revision${mode==='C'?', publication and order':''}`,async({page})=>{
  test.setTimeout(150000);await mkdir(out,{recursive:true});await page.setViewportSize({width:1440,height:1000});await start(page);
  await page.getByLabel('Studio design name').fill(`Dress QA Mode ${mode}`);
  await tool(page,'Design');await page.getByRole('button',{name:{A:'Upload a design template',B:'Upload clothing images',C:'Choose color or pattern'}[mode],exact:true}).click();
  const tile=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#e9d7b6"/><path d="M0 0L160 160M-80 0L80 160M80 0L240 160" stroke="#1f6f5f" stroke-width="16"/></svg>')).png().toBuffer();
  if(mode==='A')await page.getByLabel('Upload base artwork',{exact:true}).setInputFiles('public/assets/3d/studio/dress-shirt-dress/example.png');
  else await page.getByLabel(mode==='B'?'Upload front design':'Upload base artwork',{exact:true}).setInputFiles({name:'fabric.png',mimeType:'image/png',buffer:tile});
  await tool(page,'Logos');await page.getByLabel('Upload logo',{exact:true}).setInputFiles({name:'logo.png',mimeType:'image/png',buffer:tile});
  await page.getByLabel('Width (cm)',{exact:true}).fill('7');await page.getByLabel('Height (cm)',{exact:true}).fill('5');
  await tool(page,'Text');await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('DRESS 26');
  await ready(page);await page.getByRole('button',{name:'Split view',exact:true}).click();
  // R3F observes layout size asynchronously; capture the actual resized view.
  await expect.poll(()=>page.locator('.studio-3d').evaluate(root=>{const canvas=root.querySelector('canvas'),stage=root.querySelector('.garment-stage');return !!canvas&&!!stage&&Math.abs(canvas.getBoundingClientRect().width-stage.getBoundingClientRect().width)<2;})).toBe(true);
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const closeTools=page.getByRole('button',{name:'Close tool panel',exact:true});if(await closeTools.isVisible())await closeTools.click();
  await page.screenshot({path:`${out}/mode-${mode}.png`,fullPage:true});
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible({timeout:40000});
  await advanced(page);const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export clean PNG',exact:true}).click();
  const file=await download,bytes=await readFile((await file.path())!);expect((await sharp(bytes).metadata()).width).toBe(2048);await file.saveAs(`${out}/mode-${mode}-atlas.png`);
  await page.reload();await expect(page.getByLabel('Dress style',{exact:true})).toHaveValue('shirt-dress');await ready(page);
  if(mode!=='C')return;
  await page.locator('.su-header').getByRole('button',{name:'Review',exact:true}).click();
  await page.getByRole('button',{name:'Submit for review',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'submitted.'})).toBeVisible();
  await page.getByRole('button',{name:'Approve revision',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'approved.'})).toBeVisible();
  await page.getByLabel('Studio publication price').fill('700');await page.getByLabel('Studio publication fabric').fill('Cotton');await page.getByLabel('Studio publication description').fill('Reviewed shirt dress with editable pattern and logo.');
  await page.getByRole('button',{name:'Publish approved design',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Published to the existing catalog'})).toBeVisible({timeout:60000});
  const catalog=await page.evaluate(()=>JSON.parse(localStorage.getItem('salapang-tailors-shop-v3')!).designs.find((d:{name:string})=>d.name==='Dress QA Mode C'));
  expect(catalog.front_asset_path).toMatch(/^data:image\/webp/);expect(Object.keys(catalog.studio_snapshot.variantAtlases)).toHaveLength(6);expect(catalog.studio_snapshot.dressStyle).toBe('shirt-dress');
  await page.goto('/designs');await page.getByRole('button',{name:/Dress QA Mode C/}).click();
  const dialog=page.getByRole('dialog');await expect(dialog.getByText('Shirt Dress',{exact:true}).first()).toBeVisible();
  await expect(dialog.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false');await dialog.screenshot({path:`${out}/published-catalog.png`});
  await dialog.getByRole('link',{name:/Select M/}).click();await page.getByLabel('Existing customer').selectOption({index:1});
  await page.getByLabel('Jersey 1 surname',{exact:true}).fill('Dress');await page.getByLabel('Jersey 1 number',{exact:true}).fill('26');
  await page.getByRole('button',{name:'Place order',exact:true}).click();await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+$/);
  await page.getByText(/View saved design revision/).click();await expect(page.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false');await page.screenshot({path:`${out}/order-pinned-style.png`,fullPage:true});
  await page.goto('/designs');await page.getByRole('button',{name:/Dress QA Mode C/}).click();await page.getByRole('link',{name:'Use this Design',exact:true}).click();
  await expect(page.getByLabel('Dress style',{exact:true})).toHaveValue('shirt-dress');await ready(page);
  await expect(page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true})).toBeEnabled();await page.screenshot({path:`${out}/private-customization-copy.png`,fullPage:true});
});
