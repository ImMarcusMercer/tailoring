import {test,expect} from './studio-test';
import {mkdir} from 'node:fs/promises';
import {seedState} from '../lib/shop';
import {createStudioDocument} from '../lib/studio-document';

test('refund requests require approval before a verified refund is recorded and persist after reload',async({page})=>{
 const state=seedState(),order=state.orders[0];order.total=100;order.subtotal=100;
 state.payments=state.payments.filter(p=>p.order_id!==order.id);state.payments.push({id:'original-receipt',order_id:order.id,amount:100,method:'shop',reference:'ORIGINAL',status:'paid',provider:'manual',created_at:new Date().toISOString()});
 await page.addInitScript(state=>{if(!localStorage.getItem('salapang-tailors-shop-v3'))localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state));},state);
 await page.goto('/payments');const workflow=page.getByRole('region',{name:'Refund approvals',exact:true});
 await workflow.getByText('Request a refund',{exact:true}).click();await workflow.getByLabel('Refund order',{exact:true}).selectOption(order.id);
 await workflow.getByLabel('Requested refund amount').fill('60');await workflow.getByLabel('Refund reason').fill('Customer cancellation approved for review');
 await workflow.getByRole('button',{name:'Submit refund request',exact:true}).click();
 const request=workflow.getByRole('article').filter({hasText:'Customer cancellation approved for review'});await expect(request).toContainText('Pending');await expect(request.getByRole('button',{name:'Record approved refund'})).toHaveCount(0);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('salapang-tailors-shop-v3')!).payments.filter((p:{status:string})=>p.status==='refunded').length)).toBe(0);
 await request.getByLabel('Refund review note').fill('Verified with customer');await request.getByRole('button',{name:'Review refund request',exact:true}).click();
 await expect(request).toContainText('Approved');await request.getByLabel('Verified refund reference').fill('VERIFIED-REFUND-60');await request.getByRole('button',{name:'Record approved refund',exact:true}).click();
 await expect(request).toContainText('Recorded');await expect(request.getByRole('button',{name:'Record approved refund'})).toHaveCount(0);
 await page.reload();await expect(workflow.getByRole('article')).toContainText('Recorded');await expect(page.getByRole('cell',{name:/VERIFIED-REFUND-60/})).toBeVisible();
 await mkdir('artifacts/approved-roles',{recursive:true});await workflow.screenshot({path:'artifacts/approved-roles/refund-approval.png'});
});

test('administrator assigns and revokes customer design work from the shop library',async({page})=>{
 test.setTimeout(90000);const state=seedState();state.profiles.push({id:'designer-test',role:'designer',display_name:'Assigned Designer'});
 await page.addInitScript(state=>{if(!localStorage.getItem('salapang-tailors-shop-v3'))localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state));},state);
 await page.goto('/designs/studio');const document=createStudioDocument();document.name='Customer design handoff';const id=crypto.randomUUID();
 await page.evaluate(({id,document})=>new Promise<void>((resolve,reject)=>{
  const request=indexedDB.open('salapang-studio-v1',1);request.onupgradeneeded=()=>request.result.createObjectStore('drafts',{keyPath:'id'});request.onerror=()=>reject(request.error);request.onsuccess=()=>{
   const db=request.result,tx=db.transaction('drafts','readwrite');tx.objectStore('drafts').put({id,owner_id:'customer-test',revision:1,name:document.name,status:'submitted',document,updated_at:new Date().toISOString()});tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
  };
 }),{id,document});
 await page.getByRole('button',{name:'Shop design work',exact:true}).click();await page.getByRole('article').filter({hasText:'Customer design handoff'}).getByRole('link',{name:'Open design',exact:true}).click();
 await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue('Customer design handoff');
 await page.getByRole('button',{name:'Review',exact:true}).click();await page.getByText('Assign design work',{exact:true}).click();
 await page.getByLabel('Assigned designer',{exact:true}).selectOption('designer-test');await page.getByLabel('Design assignment specifications').fill('Use red accents; follow the supplied customer artwork.');
 await page.getByRole('button',{name:'Save assignment',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Design work assigned.'})).toBeVisible();
 await page.reload();await page.getByRole('button',{name:'Review',exact:true}).click();await page.getByText('Assign design work',{exact:true}).click();await expect(page.getByLabel('Assigned designer',{exact:true})).toHaveValue('designer-test');
 await mkdir('artifacts/approved-roles',{recursive:true});await page.locator('.su-review').screenshot({path:'artifacts/approved-roles/designer-assignment.png'});
 await page.getByLabel('Assigned designer',{exact:true}).selectOption('');await page.getByRole('button',{name:'Save assignment',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'Assignment removed.'})).toBeVisible();
});
