import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {studioTutorialKey} from '../lib/studio-tutorial';
const out='artifacts/studio-tutorial',key=studioTutorialKey('demo-owner');

for(const width of [1440,390])test(`first visit tour, highlights, keyboard and replay work at ${width}px`,async({page})=>{
  test.setTimeout(90000);await mkdir(out,{recursive:true});await page.setViewportSize({width,height:width===390?844:1000});
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/designs/studio/editor');
  const tour=page.locator('.su-tour-card');
  await expect(page.getByRole('dialog',{name:'Welcome to Design Studio',exact:true})).toBeVisible();
  await expect(page.locator('.studio-app')).toHaveAttribute('inert','');
  await page.getByRole('button',{name:'Close tutorial',exact:true}).focus();
  await page.keyboard.press('Shift+Tab');await expect(page.getByRole('button',{name:'Next',exact:true})).toBeFocused();
  await page.keyboard.press('Tab');await expect(page.getByRole('button',{name:'Close tutorial',exact:true})).toBeFocused();
  await page.screenshot({path:`${out}/welcome-${width}.png`});
  const titles=['Choose your clothing','Explore the 3D preview','Add your artwork','Customize an outfit','Use the 2D layout','Save and review','Replay this guide'];
  for(const title of titles){
    await page.getByRole('button',{name:'Next',exact:true}).click();
    await expect(page.getByRole('dialog',{name:title,exact:true})).toBeVisible();
    await expect(page.locator('.su-tour-spotlight')).toBeVisible();
    const box=(await tour.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);expect(box.y+box.height).toBeLessThanOrEqual(width===390?844:1000);
    await page.screenshot({path:`${out}/${title.toLowerCase().replaceAll(' ','-')}-${width}.png`});
    if(title==='Use the 2D layout')await expect(page.locator('.su-workspace')).toHaveClass(/view-2d/);
  }
  await tour.getByRole('button',{name:'Back',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Save and review',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Finish tutorial',exact:true}).click();
  await expect(tour).toHaveCount(0);await expect(page.locator('.studio-app')).not.toHaveAttribute('inert','');
  await expect(page.locator('.studio-app')).toHaveAttribute('data-stage','choose');
  await expect(page.getByLabel('Studio design name')).toHaveValue('Untitled design');
  await expect(page.getByRole('button',{name:'Undo',exact:true})).toBeDisabled();
  expect(await page.evaluate(key=>localStorage.getItem(key),key)).toBe('seen');
  await expect(page.getByRole('button',{name:'Studio help',exact:true})).toBeVisible();
  await page.reload();await page.waitForTimeout(650);await expect(tour).toHaveCount(0);
  await page.getByRole('button',{name:'Studio help',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Welcome to Design Studio',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Skip tutorial',exact:true}).click();
  await expect(page.getByRole('button',{name:'Studio help',exact:true})).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});

test('replay preserves unsaved artwork, selected inspector, 2D view and lower session',async({page})=>{
  test.setTimeout(90000);await page.addInitScript(key=>localStorage.setItem(key,'seen'),key);
  await page.goto('/designs/studio/editor');await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await page.getByLabel('Studio design name').fill('Keep tutorial artwork');
  await page.getByRole('button',{name:'Text tool',exact:true}).click();await page.getByRole('button',{name:'Add text / number',exact:true}).click();await page.getByLabel('Layer text',{exact:true}).fill('KEEP 27');
  await page.getByRole('button',{name:'2D Layout',exact:true}).click();
  await page.getByRole('button',{name:'Studio help',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Welcome to Design Studio'})).toBeVisible();
  await page.getByRole('button',{name:'Next',exact:true}).click();await page.keyboard.press('Escape');
  await expect(page.locator('.su-tour')).toHaveCount(0);
  await expect(page.locator('.su-workspace')).toHaveClass(/view-2d/);await expect(page.locator('.su-inspector')).toBeVisible();
  await expect(page.getByLabel('Layer text',{exact:true})).toHaveValue('KEEP 27');await expect(page.getByLabel('Studio design name')).toHaveValue('Keep tutorial artwork');
  await page.getByRole('button',{name:'3D Preview',exact:true}).click();
  await page.getByLabel('Preview lower garment').selectOption('Shorts');await page.getByRole('button',{name:'Edit shorts',exact:true}).click();
  await expect(page.locator('.su-tour')).toHaveCount(0);
  await page.getByRole('button',{name:'Studio help',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Welcome to Design Studio'})).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByLabel('Studio garment')).toHaveValue('Shorts');
  await page.getByRole('button',{name:'Edit upper',exact:true}).click();await page.getByRole('button',{name:'Edit selected artwork',exact:true}).click();
  await expect(page.getByLabel('Layer text',{exact:true})).toHaveValue('KEEP 27');
});

test('skip, tips entry and blocked preference storage remain usable',async({page})=>{
  await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('salapang-studio-tutorial-'))throw new Error('Storage unavailable');return original.call(this,key,value);};});
  await page.goto('/designs/studio/editor');await expect(page.getByRole('dialog',{name:'Welcome to Design Studio'})).toBeVisible();
  await page.getByRole('button',{name:'Close tutorial',exact:true}).click();await expect(page.locator('.su-tour')).toHaveCount(0);
  await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Help & tips',exact:true}).click();
  await page.getByRole('button',{name:'Start guided tutorial',exact:true}).click();await expect(page.getByRole('dialog',{name:'Welcome to Design Studio'})).toBeVisible();
  await page.getByRole('button',{name:'Skip tutorial',exact:true}).click();await expect(page.getByRole('button',{name:'Start customizing',exact:true})).toBeVisible();
});

test('standalone pants use the shorter tour and reposition on phone resize',async({page})=>{
  test.setTimeout(60000);await page.addInitScript(key=>localStorage.setItem(key,'seen'),key);
  await page.goto('/designs/studio/editor');await page.getByLabel('Studio garment').selectOption('Pants');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();await page.getByRole('button',{name:'Studio help',exact:true}).click();
  const tour=page.locator('.su-tour-card');await expect(tour).toContainText('Step 1 of 7');
  await page.setViewportSize({width:390,height:844});
  await expect.poll(async()=>{const box=await tour.boundingBox();return Boolean(box&&box.x>=0&&box.x+box.width<=390&&box.y>=0&&box.y+box.height<=844);}).toBe(true);
  for(let step=0;step<6;step++)await tour.getByRole('button',{name:'Next',exact:true}).click();
  await expect(tour).toContainText('Step 7 of 7');await tour.getByRole('button',{name:'Finish tutorial',exact:true}).click();
  await expect(page.getByLabel('Studio garment')).toHaveValue('Pants');await expect(page.locator('.studio-app')).toHaveAttribute('data-stage','customize');
});
