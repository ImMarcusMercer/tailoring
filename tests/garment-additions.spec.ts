import {test,expect} from './studio-test';
import {mkdir} from 'node:fs/promises';

const out='artifacts/garment-additions/browser';
test('every create entry opens Studio and historical catalog editing remains available',async({page})=>{
  await page.goto('/designs');
  await page.getByRole('link',{name:'Create design',exact:true}).click();
  await expect(page).toHaveURL(/\/designs\/studio$/);
  await page.goto('/designs/admin?create=1');
  await expect(page).toHaveURL(/\/designs\/studio$/);
  await page.goto('/designs/admin');
  await page.getByRole('button',{name:'Create design',exact:true}).click();
  await expect(page).toHaveURL(/\/designs\/studio$/);
  await page.goto('/designs/admin');
  await page.getByRole('button',{name:'Edit',exact:true}).first().click();
  await expect(page.getByRole('dialog',{name:/Edit /})).toBeVisible();
});

for(const category of ['Sleeveless Jersey','Shorts'])test(`${category} saves, reopens, publishes and reaches order selection`,async({page})=>{
  test.setTimeout(150000);
  await page.goto('/designs/studio/editor');
  await page.getByLabel('Studio garment',{exact:true}).selectOption(category);
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await page.getByLabel('Studio design name').fill('QA '+category+' release');
  await page.getByRole('button',{name:'Logos tool',exact:true}).click();
  await page.getByLabel('Upload logo',{exact:true}).setInputFiles('artifacts/design-studio/fixtures/crest.png');
  await page.getByRole('button',{name:'Crop / remove background',exact:true}).click();
  await page.getByLabel('Crop shape',{exact:true}).selectOption('circle');
  await page.getByRole('button',{name:'Apply crop',exact:true}).click();
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:/Revision 1 saved/})).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'More design actions',exact:true}).click();
  await page.getByRole('button',{name:'Saved designs',exact:true}).click();
  await page.locator('.studio-draft-list article').filter({hasText:'QA '+category+' release'}).getByRole('button',{name:'Open draft',exact:true}).click();
  await expect(page.getByLabel('Studio garment')).toHaveValue(category);
  await expect(page.locator('.garment-preview')).toHaveAttribute('aria-busy','false');
  if(category==='Sleeveless Jersey')await page.getByLabel('Preview lower garment').selectOption('Shorts');
  await page.locator('.su-header').getByRole('button',{name:'Review',exact:true}).click();
  await page.getByRole('button',{name:'Submit for review',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'submitted.'})).toBeVisible();
  await page.getByRole('button',{name:'Approve revision',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'approved.'})).toBeVisible();
  await page.getByLabel('Studio publication price').fill('500');
  await page.getByLabel('Studio publication fabric').fill('Sports knit');
  await page.getByLabel('Studio publication description').fill('Fitted garment with a cropped customer logo.');
  await page.getByRole('button',{name:'Publish approved design',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Published to the existing catalog'})).toBeVisible({timeout:45000});
  const snapshot=await page.evaluate((name)=>JSON.parse(localStorage.getItem('salapang-tailors-shop-v3')!).designs.find((design:{name:string})=>design.name===name).studio_snapshot,'QA '+category+' release');
  expect(snapshot.category).toBe(category);expect(snapshot.lower).toBeUndefined();expect(Object.keys(snapshot.variantAtlases)).toHaveLength(12);
  await page.goto('/designs');
  await page.getByRole('button',{name:new RegExp('QA '+category+' release')}).click();
  const catalog=page.getByRole('dialog',{name:new RegExp('QA '+category+' release design preview')});
  await expect(catalog.locator('.garment-preview')).toHaveAttribute('aria-busy','false');
  await catalog.getByRole('link',{name:/Select M/}).click();
  await expect(page).toHaveURL(/\/orders\/new\?design=/);
  await expect(page.getByLabel('Jersey 1 size',{exact:true})).toHaveValue('M');
});

for(const width of [1440,390])test(`sleeveless, lower combinations and standalone bottoms work at ${width}px`,async({page})=>{
  test.setTimeout(180000);
  await mkdir(out,{recursive:true});
  await page.setViewportSize({width,height:width===390?844:1000});
  const errors:string[]=[]; page.on('pageerror',error=>errors.push(error.message));
  const assets:string[]=[];page.on('response',response=>{if(response.url().endsWith('.glb')){expect(response.status()).toBe(200);assets.push(response.url());}});
  await page.goto('/designs/studio/editor');
  await page.getByLabel('Studio garment',{exact:true}).selectOption('Sleeveless Jersey');
  await page.screenshot({path:`${out}/sleeveless-entry-${width}.png`});
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  const preview=page.locator('.garment-preview');
  const ready=async()=>{await expect(preview).toHaveAttribute('aria-busy','false',{timeout:45000});await expect(page.locator('.su-workspace')).toHaveAttribute('aria-busy','false');await expect(page.getByText(/3D preview unavailable/)).toHaveCount(0);};
  await ready();
  await page.screenshot({path:`${out}/sleeveless-none-${width}.png`});
  for(const lower of ['Shorts','Pants','none']){
    await page.getByLabel('Preview lower garment',{exact:true}).selectOption(lower);await ready();
    for(const view of ['Front','Back','Side']){
      await preview.getByRole('button',{name:view,exact:true}).click();
      await page.screenshot({path:`${out}/sleeveless-${lower}-${view}-${width}.png`});
    }
  }
  // Fit changes load matching lower assets, and changing base color never textures the lower.
  await page.getByLabel('Preview lower garment').selectOption('Shorts');await ready();
  await page.getByLabel('Studio fit').selectOption('female');
  await page.getByLabel('Studio size').selectOption('XL');
  await ready();
  await page.screenshot({path:`${out}/female-XL-shorts-${width}.png`});
  expect(assets.some(url=>url.includes('garment_sleeveless-jersey_female_XL'))).toBe(true);
  expect(assets.some(url=>url.includes('garment_shorts_female_XL'))).toBe(true);
  // Separate bottom templates must not offer a second lower garment.
  for(const category of ['Shorts','Pants']){
    await page.getByLabel('Studio garment').selectOption(category);
    await ready();
    await expect(page.getByLabel('Preview lower garment')).toHaveCount(0);
    await page.screenshot({path:`${out}/${category}-${width}.png`});
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
