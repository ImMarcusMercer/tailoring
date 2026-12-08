// Run with DEMO_ACCOUNT_ROLE=customer and NEXT_PUBLIC_DEMO_MODE=true on the test server.
import {test,expect} from '@playwright/test';
import {createStudioDocument} from '../lib/studio-document';
import {mkdir} from 'node:fs/promises';
test.beforeEach(async({page})=>{page.on('dialog',dialog=>void dialog.accept());await page.addInitScript(()=>localStorage.setItem('salapang-studio-tutorial-v1:demo-customer','seen'));});
async function seed(page:import('@playwright/test').Page,count:number){
 const document=createStudioDocument();
 const ids=Array.from({length:count},()=>crypto.randomUUID());
 await page.evaluate(({ids,document})=>new Promise<void>((resolve,reject)=>{
  const request=indexedDB.open('salapang-studio-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'id'});
  request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('drafts','readwrite');for(const [i,id] of ids.entries())tx.objectStore('drafts').put({id,owner_id:'demo-customer',revision:1,name:`Saved customer design ${i+1}`,status:'draft',document:{...document,name:`Saved customer design ${i+1}`},updated_at:new Date().toISOString()});tx.oncomplete=()=>{db.close();resolve();};};
 }),{ids,document});return ids;
}
test('free slots, upgrade discounts, demo activation/reset and mobile plans',async({page})=>{
 test.setTimeout(90000);await page.goto('/designs/studio');
 await seed(page,4);await page.reload();
 const usage=page.getByRole('region',{name:'Design slot usage',exact:true});
 await expect(usage).toContainText('4 / 4 saved designs');
 await expect(usage.locator('.studio-slot:not(.is-locked)')).toHaveCount(4);
 await expect(page.getByRole('link',{name:'New design',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'More design slots',exact:true})).toHaveCount(0);await expect(usage.getByRole('button',{name:'Upgrade slots',exact:true})).toHaveCount(1);await page.getByRole('link',{name:/Create a new design/}).click();
 const dialog=page.getByRole('dialog',{name:'Design subscription plans',exact:true});await expect(dialog).toBeVisible();
 const ten=dialog.getByRole('article',{name:'Premium 10 plan',exact:true}),unlimited=dialog.getByRole('article',{name:'Premium Unlimited plan',exact:true}),permanent=dialog.getByRole('article',{name:'Permanent Unlimited plan',exact:true});
 await expect(ten.locator('.plan-discount')).toHaveText('15% OFF');await expect(ten.locator('s')).toContainText('299.00');await expect(ten.locator('.plan-price')).toContainText('254.15');
 await expect(unlimited.locator('.plan-price')).toContainText('424.15');await expect(permanent.locator('.plan-price')).toContainText('999.00');await expect(permanent.locator('.plan-discount')).toHaveCount(0);
 await mkdir('artifacts/studio-membership',{recursive:true});await dialog.screenshot({path:'artifacts/studio-membership/monthly.png'});
 await dialog.getByRole('button',{name:/Yearly/}).click();await expect(ten.locator('.plan-discount')).toHaveText('25% OFF');await expect(ten.locator('s')).toContainText('3,588.00');await expect(ten.locator('.plan-price')).toContainText('2,691.00');await expect(unlimited.locator('.plan-price')).toContainText('4,491.00');
 await dialog.screenshot({path:'artifacts/studio-membership/yearly.png'});
 await ten.getByRole('button',{name:'Choose demo plan',exact:true}).click();await expect(dialog.getByRole('region',{name:'Confirm demo plan'})).toContainText('No payment will be processed');
 await dialog.getByRole('button',{name:'Activate demo plan',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('No payment was processed');
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(usage).toContainText('4 / 10 saved designs');await expect(usage.locator('.studio-slot:not(.is-locked)')).toHaveCount(10);
 await page.reload();await expect(usage).toContainText('4 / 10 saved designs');
 await page.getByRole('button',{name:'Manage plan',exact:true}).click();await dialog.getByRole('button',{name:'End demo membership',exact:true}).click();await dialog.getByRole('button',{name:'End demo membership',exact:true}).click();await expect(dialog.getByRole('status')).toContainText('designs are preserved');
 await page.setViewportSize({width:390,height:844});
 await expect(dialog.getByRole('article',{name:'Premium 10 plan',exact:true})).toBeVisible();expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await dialog.screenshot({path:'artifacts/studio-membership/mobile.png'});
 await permanent.getByRole('button',{name:'Choose demo plan',exact:true}).click();await dialog.getByRole('button',{name:'Activate demo plan',exact:true}).click();await expect(dialog).toContainText('No expiry');
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(usage).toContainText('4 / Unlimited saved designs');
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('quijada-studio-demo-membership-v1:demo-customer')||'null'));expect(stored.expiresAt).toBeNull();
});
test('fifth save is blocked, existing revision remains editable, expired plan preserves all drafts',async({page})=>{
 test.setTimeout(100000);await page.goto('/designs/studio');const ids=await seed(page,4);
 await page.goto('/designs/studio/editor?new=1');await page.getByLabel('Studio design name',{exact:true}).fill('Fifth should not save');await page.getByRole('button',{name:'Save draft',exact:true}).click();
 await expect(page.locator('.su-announcements [role=alert]')).toContainText('Design slot limit reached');
 await page.goto('/designs/studio');await page.getByRole('button',{name:'Upgrade slots',exact:true}).click();await expect(page.getByRole('dialog',{name:'Design subscription plans'})).toBeVisible();await page.getByRole('button',{name:'Close',exact:true}).click();
 await page.goto(`/designs/studio/editor?draft=${ids[0]}`);await page.getByLabel('Studio design name',{exact:true}).fill('Existing design updated');await page.getByRole('button',{name:'Save draft',exact:true}).click();await expect(page.getByLabel('Design save status')).toContainText('Saved');
 await page.evaluate(()=>localStorage.setItem('quijada-studio-demo-membership-v1:demo-customer',JSON.stringify({plan:'ten',cycle:'monthly',startedAt:'2020-01-01T00:00:00.000Z',expiresAt:'2020-02-01T00:00:00.000Z'})));
 await page.goto('/designs/studio');await expect(page.getByRole('region',{name:'Design slot usage'})).toContainText('4 / 4');await expect(page.getByRole('article')).toHaveCount(4);
});

test('two editor tabs cannot take the same last free slot',async({page,context})=>{
 test.setTimeout(100000);await page.goto('/designs/studio');await seed(page,3);
 const second=await context.newPage();second.on('dialog',dialog=>void dialog.accept());
 await Promise.all([page.goto('/designs/studio/editor?new=1'),second.goto('/designs/studio/editor?new=1')]);
 await page.getByLabel('Studio design name',{exact:true}).fill('Race design A');await second.getByLabel('Studio design name',{exact:true}).fill('Race design B');
 await Promise.all([page.getByRole('button',{name:'Save draft',exact:true}).click(),second.getByRole('button',{name:'Save draft',exact:true}).click()]);
 await expect.poll(async()=>{
  const result=await Promise.all([page,second].map(async tab=>({saved:(await tab.getByLabel('Design save status').textContent())?.includes('Saved'),blocked:await tab.locator('.su-announcements [role=alert]').filter({hasText:'Design slot limit reached'}).count()})));
  return result.filter(r=>r.saved).length===1&&result.filter(r=>r.blocked).length===1;
 },{timeout:45000}).toBe(true);
 await page.goto('/designs/studio');await expect(page.getByRole('region',{name:'Design slot usage'})).toContainText('4 / 4 saved designs');await expect(page.getByRole('article')).toHaveCount(4);
});
