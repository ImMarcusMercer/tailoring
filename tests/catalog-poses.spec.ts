import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {seedState} from '../lib/shop';

test('administrator previews and saves real poses; catalog and neutral cutouts reopen correctly',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/designs/admin');
 await page.getByRole('button',{name:'Catalog pose',exact:true}).first().click();
 const dialog=page.getByRole('dialog',{name:'Catalog model pose',exact:true});
 const preview=dialog.locator('.garment-preview');
 await expect(preview).toHaveAttribute('aria-busy','false');
 await mkdir('artifacts/model-poses',{recursive:true});
 const neutral=await preview.locator('canvas').screenshot({path:'artifacts/model-poses/neutral-male.png'});
 await dialog.getByLabel('Catalog pose',{exact:true}).selectOption('relaxed');
 await expect(preview).toHaveAttribute('data-pose','relaxed');
 await expect(preview).toHaveAttribute('aria-busy','false');
 const relaxed=await preview.locator('canvas').screenshot({path:'artifacts/model-poses/relaxed-male.png'});
 expect(relaxed.equals(neutral)).toBe(false);
 await dialog.getByRole('button',{name:'Female',exact:true}).click();
 await expect(preview).toHaveAttribute('aria-busy','false');
 await preview.screenshot({path:'artifacts/model-poses/relaxed-female.png'});
 await dialog.getByLabel('Catalog pose',{exact:true}).selectOption('staggered');
 await expect(preview).toHaveAttribute('aria-busy','false');
 await preview.screenshot({path:'artifacts/model-poses/staggered-female.png'});
 await dialog.getByRole('button',{name:'Save catalog pose',exact:true}).click();
 await expect(dialog).not.toBeVisible();
 await page.reload();
 await page.getByRole('button',{name:'Catalog pose',exact:true}).first().click();
 await expect(dialog.getByLabel('Catalog pose',{exact:true})).toHaveValue('staggered');
 await dialog.getByRole('button',{name:'Close',exact:true}).click();
 await page.goto('/designs');
 await page.getByLabel('Catalog preview type',{exact:true}).selectOption('3d');
 const card=page.locator('.design-card').first();
 await expect(card.locator('.catalog-garment img')).toBeVisible({timeout:45000});
 await card.screenshot({path:'artifacts/model-poses/catalog-staggered.png'});
 await card.click();
 const detail=page.locator('dialog.design-dialog');
 await expect(detail.locator('.garment-preview')).toHaveAttribute('data-pose','staggered');
 await detail.getByLabel('Detail preview type',{exact:true}).selectOption('2d');
 await expect(detail.locator('.garment-preview')).toHaveAttribute('data-pose','neutral');
 await detail.getByLabel('Detail preview type',{exact:true}).selectOption('3d');
 await detail.getByLabel('Model pose',{exact:true}).selectOption('relaxed');
 await expect(detail.locator('.garment-preview')).toHaveAttribute('data-pose','relaxed');
});

test('mobile pose preview supports a sleeveless outfit, pants and a dress',async({page})=>{
 test.setTimeout(120000);
 const state=seedState();
 const categories=['Sleeveless Jersey','Pants','Dress'];
 state.designs=categories.map((category,i)=>({...state.designs[0],id:`pose-${i}`,name:`Pose ${category}`,category,catalog_pose:'staggered' as const}));
 await page.addInitScript(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),state);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/designs/admin');
 await mkdir('artifacts/model-poses',{recursive:true});
 for(let i=0;i<categories.length;i++) {
  await page.getByRole('button',{name:'Catalog pose',exact:true}).nth(i).click();
  const dialog=page.getByRole('dialog',{name:'Catalog model pose',exact:true}),preview=dialog.locator('.garment-preview');
  await expect(preview).toHaveAttribute('aria-busy','false');
  if(i===0){await dialog.getByLabel('Preview lower garment',{exact:true}).selectOption('Shorts');await expect(preview).toHaveAttribute('aria-busy','false');}
  await dialog.getByRole('button',{name:'Female',exact:true}).click();
  await expect(preview).toHaveAttribute('aria-busy','false');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await preview.screenshot({path:`artifacts/model-poses/mobile-${i}.png`});
  await dialog.getByRole('button',{name:'Close',exact:true}).click();
 }
});
