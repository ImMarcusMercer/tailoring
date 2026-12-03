import {test,expect} from './studio-test';
import {mkdir,readFile} from 'node:fs/promises';
import sharp from 'sharp';
test('download the actual UV guide, create external asymmetric artwork and reupload without generating geometry',async({page})=>{
  await mkdir('artifacts/design-studio/template-roundtrip',{recursive:true});
  const meshes:string[]=[];page.on('response',response=>{if(response.url().endsWith('.glb'))meshes.push(response.url());});
  await page.goto('/designs/studio/editor');await page.getByRole('button',{name:'Start customizing',exact:true}).click();await page.getByRole('button',{name:'Design tool',exact:true}).click();await page.getByRole('button',{name:'Upload a design template',exact:true}).click();
  await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
  const before=meshes.length,download=page.waitForEvent('download');await page.getByRole('link',{name:'Download template',exact:true}).click();const guide=await download;
  await guide.saveAs('artifacts/design-studio/template-roundtrip/downloaded-guide.png');expect((await sharp(await guide.path()).metadata()).width).toBe(2048);
  await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();await page.getByText('Template files & metadata',{exact:true}).click();const jsonDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Download template metadata',exact:true}).click();const metadata=await jsonDownload;
  const template=JSON.parse(await readFile((await metadata.path())!,'utf8'));expect(template.version).toBe('retail-panels-v2-uv1');expect(Object.keys(template.variants)).toHaveLength(12);
  const red=await sharp({create:{width:1024,height:1188,channels:4,background:'#e5483e'}}).png().toBuffer();
  const blue=await sharp({create:{width:1024,height:1188,channels:4,background:'#2258bb'}}).png().toBuffer();
  await sharp({create:{width:2048,height:2048,channels:4,background:'#2a977e'}}).composite([{input:red,left:0,top:860},{input:blue,left:1024,top:860}]).png().toFile('artifacts/design-studio/template-roundtrip/external-asymmetric-atlas.png');
  await page.getByLabel('Upload base artwork',{exact:true}).setInputFiles('artifacts/design-studio/template-roundtrip/external-asymmetric-atlas.png');await expect(page.getByLabel('Upload logo',{exact:true})).toBeEnabled();
  await page.locator('.su-header').getByRole('button',{name:'Review',exact:true}).click();await page.getByLabel('Confirm UV layout and coverage',{exact:true}).check();await page.getByRole('button',{name:'Submit for review',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'submitted.'})).toBeVisible();
  expect(meshes.length).toBe(before);await page.locator('.studio-3d').screenshot({path:'artifacts/design-studio/template-roundtrip/front.png'});await page.getByRole('button',{name:'Back',exact:true}).click();await page.locator('.studio-3d').screenshot({path:'artifacts/design-studio/template-roundtrip/back.png'});
});
