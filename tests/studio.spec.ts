import { test, expect, type Page } from './studio-test';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
const fixtures = 'artifacts/design-studio/fixtures', out = 'artifacts/studio-ui/regression';
async function advanced(page:Page){await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Advanced tools & export',exact:true}).click();}
async function tool(page:Page,name:string){const button=page.getByRole('button',{name:name+' tool',exact:true});if(await button.getAttribute('aria-pressed')!=='true')await button.click();}
async function review(page:Page){await page.locator('.su-header').getByRole('button',{name:'Review',exact:true}).click();}
async function edit(page:Page){if(!(await page.locator('.su-inspector').isVisible()))await page.getByRole('button',{name:'Edit selected artwork',exact:true}).click();await page.locator('.su-inspector').getByRole('button',{name:'Edit',exact:true}).click();}
test.beforeEach(async ({ page }) => { await page.goto('/designs/studio/editor'); await page.getByRole('button', { name: 'Start customizing', exact: true }).click(); await expect(page.getByRole('heading', { name: 'Salapang Design Studio', exact: true })).toHaveCount(1); });

test('rectangle, square, background masks, restore and keyboard cancellation preserve real pixels',async({page})=>{
    await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/emblem.jpg');await page.getByRole('button',{name:'Crop / remove background',exact:true}).click();const crop=page.getByRole('dialog',{name:'Prepare logo'});
    await crop.getByLabel('Crop shape',{exact:true}).selectOption('rectangle');await crop.getByLabel('Crop width',{exact:true}).fill('.8');await crop.getByLabel('Crop height',{exact:true}).fill('.6');await crop.getByLabel('Crop panX',{exact:true}).fill('.05');await crop.getByLabel('Crop rotation',{exact:true}).fill('5');await expect(crop.getByAltText('Processed logo with alpha mask')).toBeVisible();
    await crop.getByRole('button',{name:'Reset crop',exact:true}).click();await crop.getByLabel('Crop shape',{exact:true}).selectOption('square');await crop.getByRole('button',{name:'Keep original background',exact:true}).click();
    await expect.poll(async()=>{const src=await crop.getByAltText('Processed logo with alpha mask').getAttribute('src');if(!src)return -1;return (await sharp(Buffer.from(src.split(',')[1],'base64')).ensureAlpha().raw().toBuffer())[3];}).toBe(255);
    await crop.getByRole('button',{name:'Remove background',exact:true}).click();await expect.poll(async()=>{const src=await crop.getByAltText('Processed logo with alpha mask').getAttribute('src');if(!src)return -1;return (await sharp(Buffer.from(src.split(',')[1],'base64')).ensureAlpha().raw().toBuffer())[3];}).toBe(0);
    await crop.getByLabel('Crop tool',{exact:true}).selectOption('restore');await crop.locator('canvas').scrollIntoViewIfNeeded();const box=await crop.locator('canvas').boundingBox();await page.mouse.move(box!.x+2,box!.y+2);await page.mouse.down();await page.mouse.move(box!.x+3,box!.y+3);await page.mouse.up();await expect.poll(async()=>{const src=await crop.getByAltText('Processed logo with alpha mask').getAttribute('src');if(!src)return -1;return (await sharp(Buffer.from(src.split(',')[1],'base64')).ensureAlpha().raw().toBuffer())[3];}).toBe(255);
    await crop.getByRole('button',{name:'Undo crop',exact:true}).click();await crop.getByRole('button',{name:'Redo crop',exact:true}).click();await mkdir(out,{recursive:true});await crop.screenshot({path:`${out}/mask-restore.png`});await page.keyboard.press('Escape');await expect(crop).toHaveCount(0);await expect(page.getByRole('button',{name:'Crop / remove background',exact:true})).toBeFocused();
});
test('2D export remains usable when WebGL is unavailable',async({page})=>{await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:Parameters<typeof original>){if(String(args[0]).includes('webgl'))return null;return original.apply(this,args);} as typeof original;});await page.reload();await expect(page.locator('p').filter({hasText:/3D preview unavailable|3D requires WebGL/})).toBeVisible();await page.getByRole('button',{name:'Start customizing',exact:true}).click();await tool(page,'Graphics');await page.getByRole('button',{name:'Add shape',exact:true}).click();await advanced(page);const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export clean PNG',exact:true}).click();const result=await pending;expect((await sharp(await result.path()).metadata()).width).toBe(2048);});
for (const width of [390, 1440])
    test(`measured studio load and composition at ${width}px`, async ({ page }) => { await page.setViewportSize({ width, height: 900 }); await page.addInitScript(() => { (window as Window & {
        studioMetrics?: unknown[];
    }).studioMetrics = []; window.addEventListener('salapang-preview-metrics', e => (window as Window & {
        studioMetrics?: unknown[];
    }).studioMetrics?.push((e as CustomEvent).detail)); }); const start = Date.now(); await page.reload(); await expect(page.getByRole('group', { name: 'Male garment preview', exact: true })).toHaveAttribute('aria-busy', 'false'); await expect(page.getByLabel('Compositor timing', { exact: true })).not.toHaveText('Last 1024 px composition: 0 ms'); await page.waitForFunction(() => ((window as Window & {
        studioMetrics?: unknown[];
    }).studioMetrics?.length || 0) > 0); const metrics = await page.evaluate(() => ({ resources: performance.getEntriesByType('resource').filter(e => e.name.endsWith('.glb')).map(e => ({ name: e.name.split('/').pop(), milliseconds: e.duration, transferBytes: (e as PerformanceResourceTiming).transferSize })), heapBytes: (performance as Performance & {
            memory?: {
                usedJSHeapSize: number;
            };
        }).memory?.usedJSHeapSize, gpu: (window as Window & {
            studioMetrics?: unknown[];
        }).studioMetrics, composition: document.querySelector('output[aria-label="Compositor timing"]')?.textContent })); await mkdir('artifacts/studio-ui/performance', { recursive: true }); await writeFile(`artifacts/studio-ui/performance/${width}.json`, JSON.stringify({ viewport: width, elapsedReadyMs: Date.now() - start, environment: 'Installed Chrome; SwiftShader software WebGL; emulated viewport, not physical mobile hardware', ...metrics }, null, 2)); });
test('3D UV placement, panel warp, pattern controls and physical-size retention',async({page})=>{test.setTimeout(90000);await page.getByLabel('Upload logo',{exact:true}).setInputFiles(fixtures+'/crest.png');await advanced(page);await page.getByLabel('Horizontal position (0–1)',{exact:true}).fill('.2');await page.getByRole('button',{name:'Place on clothing',exact:true}).click();const canvas=page.locator('.studio-3d canvas');await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');const b=await canvas.boundingBox();await page.mouse.click(b!.x+b!.width*.5,b!.y+b!.height*.48);await expect(page.getByRole('button',{name:'Place on clothing',exact:true})).toBeVisible();await advanced(page);await expect(page.getByLabel('Horizontal position (0–1)',{exact:true})).not.toHaveValue('0.2');await page.getByText('Four-corner correction',{exact:true}).click();await page.getByLabel('Warp corner 1 x',{exact:true}).fill('.15');await edit(page);await page.getByLabel('Rotation (degrees)',{exact:true}).fill('20');await page.getByLabel('Opacity (%)',{exact:true}).press('End');for(let i=0;i<20;i++)await page.getByLabel('Opacity (%)',{exact:true}).press('ArrowLeft');await page.getByLabel('Width (cm)',{exact:true}).fill('8');await page.getByLabel('Studio size',{exact:true}).selectOption('XS');await expect(page.getByLabel('Width (cm)',{exact:true})).toHaveValue('8');await tool(page,'Design');await page.getByLabel('Upload base artwork',{exact:true}).setInputFiles(fixtures+'/tile.png');await page.getByLabel('Repeat size (cm)',{exact:true}).fill('12');await page.getByLabel('Pattern rotation (degrees)',{exact:true}).fill('25');await advanced(page);await page.getByLabel('Pattern horizontal offset (cm)',{exact:true}).fill('3');await mkdir(out,{recursive:true});await expect(page.getByRole('region',{name:'Garment workspace'})).toHaveAttribute('aria-busy','false');await page.locator('.studio-3d').screenshot({path:out+'/direct-3d-placement.png'});});
for (const mode of ['A', 'B', 'C'])
    test(`Mode ${mode}: artwork, circle logo alpha, placement, draft reopen and clean export`, async ({ page }) => {
        test.setTimeout(150000);
        await mkdir(out, { recursive: true });
        const errors: string[] = [];
        page.on('pageerror', e => errors.push(e.message));
        await tool(page,'Design');await page.getByRole('button',{name:({A:'Upload a design template',B:'Upload clothing images',C:'Choose color or pattern'} as Record<string,string>)[mode],exact:true}).click();
        await page.getByLabel('Studio design name', { exact: true }).fill(`QA Mode ${mode}`);
        if (mode === 'A') {
            await page.getByLabel('Upload base artwork', { exact: true }).setInputFiles(fixtures + '/tile.png');
            await expect(page.locator('p[role=alert]')).toContainText('2048');
            await page.getByLabel('Upload base artwork', { exact: true }).setInputFiles('public/assets/3d/studio/jersey/example.png');
        }
        else {
            await page.getByLabel('Upload base artwork', { exact: true }).setInputFiles(fixtures + '/tile.png');
        }
        await expect(page.getByLabel('Upload logo', { exact: true })).toBeEnabled();
        await page.getByLabel('Upload logo', { exact: true }).setInputFiles(fixtures + '/emblem.jpg');
        await expect(page.getByLabel('Layer name', { exact: true })).toHaveValue('emblem.jpg');
        await page.getByRole('button', { name: 'Crop / remove background', exact: true }).click();
        const crop = page.getByRole('dialog', { name: 'Prepare logo' });
        await crop.getByLabel('Crop shape', { exact: true }).selectOption('circle');
        await crop.getByLabel('Crop zoom', { exact: true }).fill('1.2');
        await expect(crop.getByAltText('Processed logo with alpha mask')).toBeVisible();
        await expect.poll(async () => { const src = await crop.getByAltText('Processed logo with alpha mask').getAttribute('src'); if (!src)
            return false; const { data, info } = await sharp(Buffer.from(src.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return data[3] === 0 && data[(Math.floor(info.height / 2) * info.width + Math.floor(info.width / 2)) * 4 + 3] === 255; }).toBe(true);
        const prepared = await crop.getByAltText('Processed logo with alpha mask').getAttribute('src');
        await writeFile(`${out}/mode-${mode}-cropped-logo.png`, Buffer.from(prepared!.split(',')[1], 'base64'));
        await crop.screenshot({ path: `${out}/mode-${mode}-circle-cropper.png` });
        await crop.getByRole('button', { name: 'Apply crop', exact: true }).click();
        await expect(crop).toHaveCount(0);
        await page.getByLabel('Placement preset', { exact: true }).selectOption('left');
        await page.getByLabel('Width (cm)', { exact: true }).fill('8');
        await page.getByLabel('Studio size', { exact: true }).selectOption('XXL');
        await expect(page.getByLabel('Width (cm)', { exact: true })).toHaveValue('8');
        await page.getByLabel('Studio fit', { exact: true }).selectOption('female');
        await page.getByRole('button', { name: 'Duplicate layer', exact: true }).click();
        await advanced(page);await page.getByLabel('Horizontal position (0–1)', { exact: true }).fill('.4');await page.getByRole('button',{name:'Show layers',exact:true}).click();
        await page.getByRole('button', { name: 'Send backward', exact: true }).click();
        await tool(page,'Text');await page.getByRole('button', { name: 'Add text / number', exact: true }).click();
        await page.getByLabel('Layer text', { exact: true }).fill('ST 27');
        await page.getByLabel('Layer panel', { exact: true }).selectOption('back');
        await page.getByLabel('Width (cm)', { exact: true }).fill('10');
        await page.getByRole('button', { name: 'Save draft', exact: true }).click();
        await expect(page.getByRole('status').filter({ hasText: 'Revision 1 saved.' })).toBeVisible();
        await page.reload();
        await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button',{name:'Saved designs',exact:true}).click();
        const record = page.locator('.studio-draft-list article').filter({ hasText: `QA Mode ${mode}` });
        await record.getByRole('button', { name: 'Open draft', exact: true }).click();
        await expect(page.getByLabel('Studio design name', { exact: true })).toHaveValue(`QA Mode ${mode}`);
        await expect(page.locator('.studio-layer-row')).toHaveCount(3 + (mode === 'B' ? 1 : 0));
        await advanced(page);const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export clean PNG', exact: true }).click();
        const file = await download;
        await file.saveAs(`${out}/mode-${mode}-clean-atlas.png`);
        const meta = await sharp(await file.path()).metadata();
        expect(meta.width).toBe(2048);
        expect(meta.height).toBe(2048);
        await page.locator('.studio-3d').screenshot({ path: `${out}/mode-${mode}-3d.png` });
        await page.screenshot({ path: `${out}/mode-${mode}-workspace.png`, fullPage: true });
        expect(errors).toEqual([]);
        if (mode === 'B') {
            await review(page);await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
            await expect(page.locator('p[role=alert]')).toContainText('confirm intentional base-color panels');
            for (const checkbox of await page.locator('.studio-panel-status input[type=checkbox]').all())
                await checkbox.check();
            await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: 'submitted.' })).toBeVisible();
        }
        if (mode === 'C') {
            await review(page);await page.getByRole('button', { name: 'Submit for review', exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: 'submitted.' })).toBeVisible();
            await page.getByRole('button', { name: 'Approve revision', exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: 'approved.' })).toBeVisible();
            await page.getByLabel('Studio publication price', { exact: true }).fill('500');
            await page.getByLabel('Studio publication fabric', { exact: true }).fill('Cotton');
            await page.getByLabel('Studio publication description', { exact: true }).fill('Studio pattern and cropped emblem tested through publication.');
            await page.getByRole('button', { name: 'Publish approved design', exact: true }).click();
            await expect(page.getByRole('status').filter({ hasText: 'Published to the existing catalog' })).toBeVisible({timeout:30000});
            await page.goto('/designs');
            await page.getByRole('button', { name: /QA Mode C/ }).click();
            await expect(page.getByRole('dialog')).toBeVisible();
            await expect(page.getByRole('group', {name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
            await page.getByRole('dialog').screenshot({ path: `${out}/published-catalog.png` });
            await page.getByRole('dialog').getByRole('link',{name:/Select M/}).click();
            await page.getByLabel('Existing customer').selectOption({index:1});
            await page.getByLabel('Jersey 1 surname',{exact:true}).fill('Studio');
            await page.getByLabel('Jersey 1 number',{exact:true}).fill('27');
            await page.getByRole('button',{name:'Place order',exact:true}).click();
            await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+$/);
            await page.getByText('View saved design revision 3',{exact:true}).click();
            await expect(page.getByText('This preview uses the artwork revision saved with this order.',{exact:true})).toBeVisible();
            await expect(page.getByRole('group',{name:'Male garment preview',exact:true})).toHaveAttribute('aria-busy','false');
            await page.getByRole('group',{name:'Male garment preview',exact:true}).screenshot({path:`${out}/pinned-order-garment.png`});
            await page.screenshot({path:`${out}/pinned-order-revision.png`,fullPage:true});
            const pinned=await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('salapang-tailors-shop-v3')!);return state.order_items.find((i:{studio_snapshot?:{draftId:string}})=>i.studio_snapshot)?.studio_snapshot;});
            expect(pinned.revision).toBe(3);expect(Object.keys(pinned.variantAtlases)).toHaveLength(12);expect(pinned.variantAtlases.male_XS).not.toBe(pinned.variantAtlases.male_XXL);
        }
    });
test('Mode B combined split, local background removal, crop re-edit, undo and package round trip', async ({ page }) => { test.setTimeout(120000); await tool(page,'Design');await page.getByRole('button',{name:'Upload clothing images',exact:true}).click(); await page.getByLabel('Upload base artwork', { exact: true }).setInputFiles(fixtures + '/emblem.jpg'); await advanced(page);await page.getByRole('button', { name: 'Split combined front / back', exact: true }).click(); await expect(page.locator('.studio-layer-row')).toHaveCount(3); await page.getByLabel('Upload logo', { exact: true }).setInputFiles(fixtures + '/crest.png'); await page.getByRole('button', { name: 'Crop / remove background', exact: true }).click(); const dialog = page.getByRole('dialog', { name: 'Prepare logo' }); await dialog.getByLabel('Crop shape', { exact: true }).selectOption('square'); await dialog.getByRole('button', { name: 'Remove background', exact: true }).click(); await dialog.getByRole('button', { name: 'Undo crop', exact: true }).click(); await dialog.getByLabel('Crop tool', { exact: true }).selectOption('erase'); const canvas = dialog.locator('canvas'); const box = await canvas.boundingBox(); await page.mouse.move(box!.x + box!.width * .1, box!.y + box!.height * .1); await page.mouse.down(); await page.mouse.move(box!.x + box!.width * .3, box!.y + box!.height * .3, { steps: 5 }); await page.mouse.up(); await dialog.getByRole('button', { name: 'Apply crop', exact: true }).click(); await page.getByRole('button', { name: 'Crop / remove background', exact: true }).click(); await expect(dialog.getByLabel('Crop shape', { exact: true })).toHaveValue('square'); await dialog.getByRole('button', { name: 'Cancel', exact: true }).click(); await advanced(page);const pending = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export editable package', exact: true }).click(); const downloaded = await pending; const path = await downloaded.path(); await page.getByRole('button',{name:'More design actions',exact:true}).click();await page.getByRole('button', { name: 'New design', exact: true }).click();await page.getByRole('button',{name:'Continue without saving',exact:true}).click();await page.getByRole('button',{name:'Start customizing',exact:true}).click();await advanced(page); await page.getByLabel('Import design package', { exact: true }).setInputFiles(path!); await expect(page.locator('.studio-layer-row')).toHaveCount(4); await page.getByLabel('Input classification', { exact: true }).selectOption('photo'); await page.route('**/api/custom-design/generate',route=>route.fulfill({status:503,json:{error:'Cloudflare Workers AI is not configured on the server.'}})); await page.getByRole('button',{name:'AI Design tool',exact:true}).click(); await page.getByLabel('AI artwork description',{exact:true}).fill('A flat navy sport print with white accents.'); await page.getByRole('button',{name:'Generate artwork',exact:true}).click(); await expect(page.locator('p[role=alert]')).toContainText('not configured'); await expect(page.locator('.studio-layer-row')).toHaveCount(4); });
test('safe raster uploads, package version rejection, private endpoint authorization and mobile layout', async ({ page, request }) => { await page.getByLabel('Upload logo', { exact: true }).setInputFiles(fixtures + '/unsafe.svg'); await expect(page.locator('p[role=alert]')).toContainText('SVG'); const response = await request.post('/api/studio/assets', { data: 'bad', headers: { 'content-type': 'image/svg+xml' } }); expect(response.status()).toBe(401); expect((await request.get('/api/studio/drafts')).status()).toBe(401); const bad = { version: 1, templateVersion: 'unknown' }; await mkdir(out, { recursive: true }); await writeFile(`${out}/invalid.studio.json`, JSON.stringify(bad)); await advanced(page);await page.getByLabel('Import design package', { exact: true }).setInputFiles(`${out}/invalid.studio.json`); await expect(page.locator('p[role=alert]')).toBeVisible(); await page.setViewportSize({ width: 390, height: 844 }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.screenshot({ path: `${out}/mobile-studio.png`, fullPage: true }); });
