/** Real concurrent PostgreSQL checks against LOCAL_DATABASE_URL only.
 * Uses isolated fixtures and removes them in finally; never contacts hosted data.
 */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,writeFileSync,unlinkSync} from 'node:fs';
import {openLocalDatabase} from './local-db.mjs';
const db=openLocalDatabase();
const owner=crypto.randomUUID(),staff=crypto.randomUUID(),customer=crypto.randomUUID(),design=crypto.randomUUID(),item=crypto.randomUUID();
const orderIds=Array.from({length:7},()=>crypto.randomUUID());
const draft=crypto.randomUUID(),atlasIds=[crypto.randomUUID(),crypto.randomUUID()];
const manifest='artifacts/transaction-audit-fixtures.json';
if(existsSync(manifest))throw new Error('An earlier audit fixture manifest needs cleanup before running again.');
writeFileSync(manifest,JSON.stringify({owner,staff,customer,design,item,orderIds,draft,atlasIds},null,2));
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
const json=value=>`${quote(JSON.stringify(value))}::jsonb`;
const identity=(id=owner)=>`select set_config('request.jwt.claim.sub',${quote(id)},true),set_config('request.jwt.claims',${quote(JSON.stringify({sub:id,aal:'aal2'}))},true);set local role authenticated;`;
const mutate=command=>`select public.atelier_mutate(${json(command)});`;
const query=(sql,onOutput)=>new Promise((resolve,reject)=>{
 const child=spawn(db.psql,['-X','-w','-q','-A','-t','-v','ON_ERROR_STOP=1'],{env:{...db.env,PGAPPNAME:'salapang-transaction-audit'},windowsHide:true,stdio:['pipe','pipe','pipe']});
 let output='',error='';child.stdout.on('data',chunk=>{output+=chunk;onOutput?.(output);});child.stderr.on('data',chunk=>{error+=chunk;});
 child.on('error',reject);child.on('close',code=>resolve({code,output,error}));child.stdin.end(sql);
});
const run=(command,id=owner)=>query(`begin;${identity(id)}${mutate(command)}select pg_sleep(0.15);commit;`);
const payment=(order_id,amount,reference=crypto.randomUUID())=>({type:'payment.record',id:crypto.randomUUID(),order_id,amount,method:'bank',reference,status:'paid',provider:'manual'});
const stock=(order_id,quantity)=>({type:'stock.record',id:crypto.randomUUID(),inventory_item_id:item,order_id,transaction_type:'reserve',quantity,unit_cost:0,notes:'Concurrency fixture'});
const successes=results=>results.filter(r=>r.code===0).length;
const count=sql=>Number(db.query(sql)[0].count);
try{
 db.execute(`begin;
 insert into auth.users(id,email) values(${quote(owner)},${quote(`${owner}@audit.invalid`)}),(${quote(staff)},${quote(`${staff}@audit.invalid`)});
 update public.profiles set role=case when id=${quote(owner)}::uuid then 'owner'::public.user_role else 'staff'::public.user_role end where id in (${quote(owner)},${quote(staff)});
 insert into public.customers(id,full_name,phone) values(${quote(customer)},'Concurrency audit fixture','00000000000');
 insert into public.designs(id,name,category,description,base_price,fabric,available_sizes,is_published) values(${quote(design)},'Concurrency audit fixture','Jersey','Temporary concurrency test fixture',100,'Cotton',array['M'],true);
 insert into public.inventory_items(id,sku,name,category,unit,reorder_level,default_cost,is_active) values(${quote(item)},${quote(`AUDIT-${item}`)},'Concurrency audit fixture','Fabric','meter',0,0,true);
 ${identity()}
 ${orderIds.map(id=>mutate({type:'order.create',id,customer_id:customer,customerName:'Concurrency audit fixture',phone:'00000000000',design_id:design,size:'M',quantity:1,jersey_details:[{size:'M',surname:'Audit',jersey_number:'1',sex:'unisex'}],measurement_profile_id:null,due_date:'2099-12-31',notes:'Temporary concurrency fixture',custom:null,method:'shop',simulate:false})).join('\n')}
 ${mutate({...stock(null,10),transaction_type:'purchase'})}commit;`);

 let results=await Promise.all([run(payment(orderIds[0],60)),run(payment(orderIds[0],60))]);
 assert.equal(successes(results),1,JSON.stringify(results));
 assert.equal(count(`select sum(amount) as count from public.payments where order_id=${quote(orderIds[0])}`),60);
 console.log('PASS concurrent receipts cannot overpay.');

 const refund=()=>({...payment(orderIds[0],40),status:'refunded'});
 results=await Promise.all([run(refund()),run(refund())]);assert.equal(successes(results),1,JSON.stringify(results));
 console.log('PASS concurrent refunds cannot exceed net receipts.');

 results=await Promise.all([run(stock(orderIds[0],6)),run(stock(orderIds[1],6))]);assert.equal(successes(results),1,JSON.stringify(results));
 assert.equal(count(`select sum(quantity) as count from public.inventory_transactions where inventory_item_id=${quote(item)} and transaction_type='reserve'`),6);
 console.log('PASS concurrent reservations cannot oversell.');

 const retry=payment(orderIds[1],40);
 results=await Promise.all([run(retry),run(retry)]);assert.equal(successes(results),2,JSON.stringify(results));
 assert.equal(count(`select count(*) from public.payments where request_id=${quote(retry.id)}`),1);
 console.log('PASS identical concurrent retries write exactly once.');

 const changed=payment(orderIds[2],40);
 results=await Promise.all([run(changed),run({...changed,amount:50})]);assert.equal(successes(results),1,JSON.stringify(results));
 console.log('PASS changed concurrent retries reject conflicting intent.');

 const reference=`DUPLICATE-${crypto.randomUUID()}`;
 results=await Promise.all([run(payment(orderIds[3],40,reference)),run(payment(orderIds[4],40,reference))]);assert.equal(successes(results),1,JSON.stringify(results));
 console.log('PASS one receipt reference cannot credit two orders concurrently.');

 assert.equal((await run(payment(orderIds[6],100))).code,0);
 const requests=[crypto.randomUUID(),crypto.randomUUID()];
 for(const id of requests)assert.equal((await run({type:'refund.request',id,order_id:orderIds[6],amount:60,method:'bank',reason:'Concurrent refund request'},staff)).code,0);
 results=await Promise.all(requests.map(id=>run({type:'refund.review',id,decision:'approved',note:'Verified refund'})));
 assert.equal(successes(results),1,JSON.stringify(results));
 const approved=requests[results.findIndex(r=>r.code===0)];
 console.log('PASS competing refund approvals cannot allocate more than received.');
 results=await Promise.all([1,2].map(()=>run({...payment(orderIds[6],60),status:'refunded',refund_request_id:approved},staff)));
 assert.equal(successes(results),1,JSON.stringify(results));
 assert.equal(count(`select count(*) from public.payments where order_id=${quote(orderIds[6])} and status='refunded'`),1);
 console.log('PASS a refund approval can be consumed only once under concurrent recording.');

 let ready;const locked=new Promise(resolve=>{ready=resolve;});
 const holder=query(`begin;select pg_advisory_xact_lock(728314901);select 'LOCK_READY';select pg_sleep(0.5);${identity()}${mutate({type:'profile.role',id:staff,role:'customer'})}commit;`,output=>{if(output.includes('LOCK_READY'))ready();});
 await locked;
 const pending=run(payment(orderIds[5],10),staff);
 assert.equal((await holder).code,0);
 const denied=await pending;assert.notEqual(denied.code,0);assert.match(denied.error,/Staff access/);
 console.log('PASS queued operations recheck roles after demotion.');

 const document={version:1,templateVersion:'retail-panels-v2-uv1',name:'Atomic publication fixture',mode:'C',category:'Jersey',size:'M',sex:'male',sources:[],layers:[]};
 db.execute(`begin;
 ${atlasIds.map(id=>`insert into public.studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values(${quote(id)},${quote(owner)},${quote(`${owner}/${id}.png`)},'atlas','image/png',100,2048,2048);`).join('\n')}
 ${identity()}
 ${[[0,'draft'],[1,'submitted'],[2,'approved']].map(([revision,status])=>`select public.studio_save(${quote(draft)},${revision},${json(document)},${quote(atlasIds[0])},${quote(status)});`).join('\n')}
 commit;`);
 const variants=atlasIds.map(id=>Object.fromEntries(['male','female'].flatMap(sex=>['XS','S','M','L','XL','XXL'].map(size=>[`${sex}_${size}`,`/api/studio/assets/${id}`]))));
 results=await Promise.all(variants.map(outputs=>query(`begin;${identity()}select public.studio_publish_prepared(${quote(draft)},3,100,'Cotton','Atomic concurrency publication',${json(outputs)});commit;`)));
 assert.equal(successes(results),1,JSON.stringify(results));
 const published=db.query(`select studio_snapshot from public.designs where studio_snapshot->>'draftId'=${quote(draft)}`);
 assert.equal(published.length,1);assert.deepEqual(published[0].studio_snapshot.variantAtlases,variants[results.findIndex(r=>r.code===0)]);
 console.log('PASS concurrent publication commits one design with the winning request artwork, without mixing outputs.');
}finally{
 db.execute(`begin;
 delete from private.transaction_requests where actor_id in (${quote(owner)},${quote(staff)});
 delete from public.refund_requests where order_id in (${orderIds.map(quote).join(',')});
 delete from public.inventory_transactions where inventory_item_id=${quote(item)};
 delete from public.orders where id in (${orderIds.map(quote).join(',')});
 delete from public.studio_revisions where draft_id=${quote(draft)};
 delete from public.studio_drafts where id=${quote(draft)};
 delete from public.designs where studio_snapshot->>'draftId'=${quote(draft)};
 delete from public.studio_assets where owner_id in (${quote(owner)},${quote(staff)});
 delete from public.inventory_items where id=${quote(item)};
 delete from public.designs where id=${quote(design)};
 delete from public.customers where id=${quote(customer)};
 delete from public.audit_logs where actor_id in (${quote(owner)},${quote(staff)}) or entity_id in (${[...orderIds,item,design,customer,owner,staff].map(quote).join(',')});
 delete from auth.users where id in (${quote(owner)},${quote(staff)});
 commit;`);
 unlinkSync(manifest);
 console.log('Temporary audit fixtures removed.');
}
