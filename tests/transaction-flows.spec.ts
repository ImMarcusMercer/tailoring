import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {seedState} from '../lib/shop';

test('refund stops production and cancellation exposes remaining refund reconciliation',async({page})=>{
 const state=seedState(),order=state.orders[0];order.status='payment_received';order.total=100;order.subtotal=100;
 state.payments=state.payments.filter(p=>p.order_id!==order.id);
 state.payments.push({id:crypto.randomUUID(),order_id:order.id,amount:100,method:'shop',reference:'ORIGINAL',status:'paid',provider:'manual',created_at:new Date().toISOString()});
 await page.addInitScript(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),state);
 await page.goto(`/orders/${order.id}`);
 const payment=page.locator('section').filter({has:page.getByRole('heading',{name:'Record payment or refund',exact:true})});
 await payment.getByLabel('Amount',{exact:true}).fill('40');await payment.getByLabel('Record type').selectOption('refunded');
 await payment.getByLabel('Receipt / reference').fill('REFUND-40');await payment.getByRole('button',{name:'Save payment record'}).click();
 await expect(page.getByRole('cell',{name:/REFUND-40/})).toBeVisible();
 await page.getByRole('button',{name:'Update status',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'outstanding payment'})).toBeVisible();
 await page.getByLabel('Next status').selectOption('cancelled');await page.getByRole('button',{name:'Update status',exact:true}).click();
 await expect(page.getByRole('alert').filter({hasText:'needs refund reconciliation'})).toBeVisible();await expect(page.getByText('Refund due',{exact:true})).toBeVisible();
 await expect(page.getByText('This order is cancelled and is not available for pickup.',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Update status',exact:true})).toHaveCount(0);
 await mkdir('artifacts/transaction-audit',{recursive:true});await page.screenshot({path:'artifacts/transaction-audit/cancelled-refund.png',fullPage:true});
});

test('invalid report ranges cannot produce or export misleading results',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/reports');
 await page.getByLabel('Report from').fill('2026-12-31');await page.getByLabel('Report to').fill('2026-12-01');
 await expect(page.getByRole('alert').filter({hasText:'The start date must be on or before the end date.'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Export CSV'})).toBeDisabled();await expect(page.getByText('Orders in period',{exact:true})).toBeHidden();
 await page.getByLabel('Report to').fill('2026-12-31');await expect(page.getByRole('button',{name:'Export CSV'})).toBeEnabled();
});

test('local design briefs persist after reload and failed storage never reports success',async({page})=>{
 await page.goto('/designs/custom');await page.getByLabel('Design name').fill('Persistent audit brief');
 await page.getByLabel('Description',{exact:true}).fill('Floral artwork for a submitted design brief');
 await page.getByRole('button',{name:'Submit request',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('saved in this browser');await expect(page.getByText('Persistent audit brief',{exact:true})).toBeVisible();
 await page.reload();await expect(page.getByText('Persistent audit brief',{exact:true})).toBeVisible();
 await page.getByLabel('Design name').fill('Must not report saved');await page.getByLabel('Description',{exact:true}).fill('Simulate unavailable browser persistence');
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key.startsWith('salapang-design-briefs-'))throw new Error('Storage unavailable');return original.call(this,key,value);};});
 await page.getByRole('button',{name:'Submit request',exact:true}).click();await expect(page.getByRole('alert').filter({hasText:'Storage unavailable'})).toBeVisible();
 await expect(page.getByRole('status')).toHaveCount(0);await expect(page.getByText('Must not report saved',{exact:true})).toHaveCount(0);
});

test('cross-origin requests cannot invoke brief or AI mutations',async({request})=>{
 for(const path of ['/api/custom-design/requests','/api/custom-design/generate','/api/assistant']){
  const response=await request.post(path,{headers:{origin:'https://untrusted.example'},data:{}});expect(response.status(),path).toBe(403);
 }
 const demo=await request.post('/api/custom-design/requests',{data:{name:'API audit brief',category:'Jersey',description:'This call must not invent a saved database record'}});
 expect(demo.status()).toBe(503);expect((await demo.json()).error).toContain('No database request was created');
});
