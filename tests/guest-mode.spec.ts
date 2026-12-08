import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {seedState} from '../lib/shop';
import {publicDesign} from '../lib/public-catalog';
const production=process.env.PLAYWRIGHT_GUEST_PRODUCTION==='true';
const out=`artifacts/guest-mode/${production?'production':'local'}`;
test.beforeEach(async({page})=>{
  const state=seedState();
  await page.addInitScript(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),{...state,designs:[...state.designs,{...state.designs[0],id:'owner-private',name:'PRIVATE OWNER DESIGN',is_published:false}],customers:[{id:'private',full_name:'PRIVATE CUSTOMER',phone:'PRIVATE PHONE'}]});
  // Production test runs without a real Supabase service. SQL/RLS permissions
  // are verified independently; this fixture exercises the real public UI.
  if(production)await page.route('**/api/catalog',route=>route.fulfill({json:{designs:state.designs.filter(d=>d.is_published).map(publicDesign),reviews:[]}}));
});

for(const width of [1440,390])test(`guest browsing is view-only with preserved sign-in destinations at ${width}px`,async({page})=>{
  test.setTimeout(90000);await mkdir(out,{recursive:true});await page.setViewportSize({width,height:width===390?844:1000});
  await page.goto('/auth');await page.getByRole('link',{name:'Continue as guest',exact:true}).click();
  await expect(page.getByText('Explore as a guest',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:/Classic Oxford/})).toBeVisible();
  await expect(page.getByText('PRIVATE OWNER DESIGN',{exact:true})).toHaveCount(0);await expect(page.getByText('PRIVATE CUSTOMER',{exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'AI help',exact:true})).toHaveCount(0);
  for(const name of ['Classic Oxford','Modern Polo','Studio Blazer']){
    await page.getByRole('button',{name:new RegExp(name)}).scrollIntoViewIfNeeded();
    await expect(page.getByRole('img',{name:`${name} finished 2D cutout`,exact:true})).toBeVisible({timeout:45000});
  }
  await page.evaluate(()=>scrollTo(0,0));
  await page.screenshot({path:`${out}/catalog-${width}.png`,fullPage:true});
  await page.getByRole('button',{name:/Classic Oxford/}).click();const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false',{timeout:45000});
  await dialog.getByRole('button',{name:'XL available',exact:true}).click();
  await expect(dialog.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false',{timeout:45000});
  await expect(dialog.getByText('Loading garment...', {exact:true})).toHaveCount(0);
  await expect(dialog.getByRole('button',{name:'Post review',exact:true})).toHaveCount(0);
  await expect(dialog.getByRole('link',{name:'Sign in to write a review',exact:true})).toBeVisible();
  const customize=await dialog.getByRole('link',{name:'Sign in to use this design',exact:true}).getAttribute('href');
  expect(new URL(customize!,'http://shop.test').searchParams.get('next')).toMatch(/^\/designs\/studio\?design=/);
  await dialog.screenshot({path:`${out}/details-${width}.png`});
  await dialog.getByRole('link',{name:'Sign in to order',exact:true}).click();await expect(page).toHaveURL(/\/auth\?next=/);
  expect(new URL(page.url()).searchParams.get('next')).toMatch(/\/orders\/new\?design=.*&size=XL/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('guest direct URLs and forged mutations cannot reach private workflows',async({page})=>{
  await page.goto('/guest');
  for(const path of ['/dashboard','/orders','/settings','/designs/studio','/designs/admin','/designs/custom']){
    await page.goto(path);await expect(page).toHaveURL(/\/auth\?next=/);expect(new URL(page.url()).searchParams.get('next')).toBe(path);
  }
  for(const path of ['/api/studio/drafts','/api/studio/publish','/api/studio/assets','/api/custom-design/requests','/api/custom-design/generate','/api/admin/users/invite','/api/assistant']){
    const response=await page.request.post(path,{data:{role:'owner',demo:true,type:'design.save'}});expect(response.status(),path).toBe(401);
  }
  expect((await page.request.get('/api/studio/assets/not-a-real-asset')).status()).toBe(404);
  expect((await page.request.get('/api/assets/studio-private/original.png')).status()).toBe(404);
});

test('public catalog API omits private records and a failed catalog load has a retry path',async({page,request})=>{
  const response=await request.get('/api/catalog');
  if(production)expect(response.status()).toBe(503);
  else{
    expect(response.status()).toBe(200);const json=await response.json();expect(json.designs.length).toBeGreaterThan(0);
    expect(json.customers).toBeUndefined();expect(json.profiles).toBeUndefined();expect(json.orders).toBeUndefined();
    expect(json.designs.every((d:{is_published:boolean})=>d.is_published)).toBe(true);
  }
  await page.unroute('**/api/catalog');await page.route('**/api/catalog',route=>route.fulfill({status:503,json:{error:'Catalog temporarily unavailable.'}}));
  await page.goto('/guest');await expect(page.getByRole('alert').filter({hasText:'Catalog temporarily unavailable.'})).toBeVisible();
  await expect(page.getByRole('button',{name:/Retry|Try again/})).toBeVisible();
});
