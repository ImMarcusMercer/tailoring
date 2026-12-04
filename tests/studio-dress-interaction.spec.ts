import {test,expect,type Page} from './studio-test';
import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';

async function start(page:Page,style:string){
  await page.setViewportSize({width:1440,height:1000});await page.goto('/designs/studio/editor');
  await page.getByLabel('Studio garment',{exact:true}).selectOption('Dress');await page.getByLabel('Dress style',{exact:true}).selectOption(style);
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await expect(page.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false');
  await page.getByRole('button',{name:'Logos tool',exact:true}).click();
  const png=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><circle cx="64" cy="64" r="50" fill="#bd3b4f"/></svg>')).png().toBuffer();
  await page.getByLabel('Upload logo',{exact:true}).setInputFiles({name:'dress-logo.png',mimeType:'image/png',buffer:png});
}
async function advanced(page:Page){await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();}

test('dress artwork can be placed directly on the 3D surface and keeps its dimensions across fits',async({page})=>{
  test.setTimeout(90000);await start(page,'a-line');
  await page.getByLabel('Width (cm)',{exact:true}).fill('7');await page.getByLabel('Height (cm)',{exact:true}).fill('5');
  await advanced(page);await page.getByLabel('Horizontal position (0–1)',{exact:true}).fill('.2');
  await page.getByRole('button',{name:'Place on clothing',exact:true}).click();
  await expect.poll(()=>page.locator('.studio-3d').evaluate(root=>{const canvas=root.querySelector('canvas'),stage=root.querySelector('.garment-stage');return !!canvas&&!!stage&&Math.abs(canvas.getBoundingClientRect().width-stage.getBoundingClientRect().width)<2;})).toBe(true);
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const bounds=await page.locator('.studio-3d canvas').boundingBox();await page.mouse.click(bounds!.x+bounds!.width*.5,bounds!.y+bounds!.height*.4);
  await expect(page.getByRole('status').filter({hasText:'Artwork placed.'})).toBeVisible();
  await advanced(page);await expect(page.getByLabel('Horizontal position (0–1)',{exact:true})).not.toHaveValue('0.2');
  await page.getByLabel('Studio size',{exact:true}).selectOption('XXL');
  await expect(page.getByRole('group',{name:'Female garment preview',exact:true})).toHaveAttribute('aria-busy','false');
  await page.getByRole('button',{name:'Edit selected artwork',exact:true}).click();
  await expect(page.getByLabel('Width (cm)',{exact:true})).toHaveValue('7');await expect(page.getByLabel('Height (cm)',{exact:true})).toHaveValue('5');
  await mkdir('artifacts/dresses/browser',{recursive:true});await page.screenshot({path:'artifacts/dresses/browser/direct-surface-placement.png',fullPage:true});
});

test('changing dress style saves the old artwork before starting a different template',async({page})=>{
  test.setTimeout(90000);await start(page,'sheath');await page.getByLabel('Studio design name').fill('Sheath original');
  await page.getByLabel('Dress style',{exact:true}).selectOption('maxi');
  const confirmation=page.getByRole('dialog',{name:'Keep your changes?',exact:true});await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button',{name:'Save and continue',exact:true}).click();
  await expect(page.getByLabel('Dress style',{exact:true})).toHaveValue('maxi');await expect(page.getByLabel('Studio design name')).toHaveValue('Untitled design');
  const saved=await page.evaluate(()=>new Promise<{style:string;layers:number}|undefined>((resolve,reject)=>{
    const request=indexedDB.open('salapang-studio-v1');request.onerror=()=>reject(request.error);request.onsuccess=()=>{
      const db=request.result,read=db.transaction('drafts').objectStore('drafts').getAll();read.onerror=()=>reject(read.error);read.onsuccess=()=>{
        const row=read.result.find(d=>d.name==='Sheath original'&&!d.id.startsWith('recovery-'));db.close();resolve(row?{style:row.document.dressStyle,layers:row.document.layers.length}:undefined);
      };
    };
  }));
  expect(saved).toEqual({style:'sheath',layers:1});
});
