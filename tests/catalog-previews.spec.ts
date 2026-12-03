import {test,expect} from './studio-test';
import {mkdir} from 'node:fs/promises';
import {seedState} from '../lib/shop';

for(const width of [1440,390])test(`finished catalog cutouts and detail 2D/3D switching at ${width}px`,async({page})=>{
  test.setTimeout(120000);
  await mkdir('artifacts/catalog-previews',{recursive:true});
  await page.setViewportSize({width,height:width===390?844:1000});
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/designs');
  await page.getByLabel('Search designs',{exact:true}).fill('Classic Oxford');
  const card=page.locator('.design-card').first();
  await expect(card.locator('.catalog-garment')).toHaveAttribute('data-preview-mode','2d');
  await expect(card.getByRole('img')).toBeVisible({timeout:45000});
  expect(await card.getByRole('img').getAttribute('src')).toMatch(/^data:image\/png/);
  await expect(card.locator('canvas')).toHaveCount(0);
  await page.screenshot({path:`artifacts/catalog-previews/cutout-${width}.png`});
  const cutout=await card.getByRole('img').getAttribute('src');
  await page.getByLabel('Catalog preview type',{exact:true}).selectOption('3d');
  await expect(card.locator('.catalog-garment')).toHaveAttribute('data-preview-mode','3d');
  await expect(card.getByRole('img')).toBeVisible({timeout:45000});
  expect(await card.getByRole('img').getAttribute('src')).not.toEqual(cutout);
  await page.screenshot({path:`artifacts/catalog-previews/model-${width}.png`});
  await card.click();
  const dialog=page.getByRole('dialog',{name:'Classic Oxford design preview'});
  await expect(dialog.getByRole('link',{name:'Use this Design',exact:true})).toBeVisible();
  await dialog.getByLabel('Preview lower garment',{exact:true}).selectOption('Shorts');
  await dialog.getByRole('group',{name:'Preview sex',exact:true}).getByRole('button',{name:'Female',exact:true}).click();
  await dialog.getByLabel('Detail preview type',{exact:true}).selectOption('2d');
  await expect(dialog.locator('.garment-preview')).toHaveAttribute('data-preview-mode','2d');
  await expect(dialog.locator('.garment-preview')).toHaveAttribute('aria-busy','false');
  await expect(dialog.getByLabel('Preview lower garment',{exact:true})).toHaveValue('Shorts');
  await expect(dialog.getByRole('button',{name:'Female',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('button',{name:'Rotate',exact:true})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Back',exact:true}).click();
  await page.screenshot({path:`artifacts/catalog-previews/detail-cutout-${width}.png`});
  await dialog.getByLabel('Detail preview type',{exact:true}).selectOption('3d');
  await expect(dialog.locator('.garment-preview')).toHaveAttribute('aria-busy','false');
  await expect(dialog.getByLabel('Preview lower garment',{exact:true})).toHaveValue('Shorts');
  await expect(dialog.getByRole('button',{name:'Female',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('button',{name:'Rotate',exact:true})).toBeVisible();
  await expect(dialog.getByRole('link',{name:/Select M/})).toHaveAttribute('href',/sex=female/);
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  expect(errors).toEqual([]);
});

test('published atlas is mapped onto the sleeveless garment, never displayed raw',async({page})=>{
  test.setTimeout(90000);
  const state=seedState(),atlas='/assets/3d/studio/sleeveless-jersey/example.png';
  // A published texture sheet exercises the same public snapshot path as Studio.
  state.designs[0]={...state.designs[0],name:'Published sleeveless',category:'Sleeveless Jersey',front_asset_path:atlas,back_asset_path:atlas,studio_snapshot:{draftId:'published-test',revision:1,templateVersion:'retail-panels-v2-uv1',atlasUrl:atlas}};
  await page.addInitScript(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),state);
  await page.goto('/designs');
  await page.getByLabel('Search designs',{exact:true}).fill('Published sleeveless');
  const card=page.locator('.design-card');
  await expect(card.getByRole('img')).toBeVisible({timeout:45000});
  expect(await card.getByRole('img').getAttribute('src')).toMatch(/^data:image\/png/);
  await card.click();
  await page.getByLabel('Detail preview type',{exact:true}).selectOption('2d');
  await expect(page.getByRole('dialog').locator('.garment-preview')).toHaveAttribute('aria-busy','false');
});

test('offscreen cards sharing an asset reuse the finished capture when scrolled into view',async({page})=>{
  test.setTimeout(60000);
  await page.setViewportSize({width:390,height:700});
  const state=seedState(),design=state.designs[0];
  state.designs=Array.from({length:6},(_,i)=>({...design,id:`shared-${i}`,name:`Shared garment ${i}`}));
  await page.addInitScript(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),state);
  await page.goto('/designs');
  const cards=page.locator('.design-card');
  await expect(cards.first().getByRole('img')).toBeVisible({timeout:45000});
  const first=await cards.first().getByRole('img').getAttribute('src');
  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards.last().getByRole('img')).toBeVisible();
  expect(await cards.last().getByRole('img').getAttribute('src')).toEqual(first);
});

