import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createStudioDocument} from '../lib/studio-document';

test('transaction audit: direct RPC and table requests cannot bypass workflow invariants',async t=>{
 const db=new PGlite();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
   create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
   create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
   create function storage.foldername(name text) returns text[] language sql immutable as $$select string_to_array(name,'/')$$;
   grant usage on schema public,auth,storage to authenticated,anon;
   alter default privileges in schema public grant all on tables to authenticated;
   alter default privileges in schema public grant usage,select on sequences to authenticated;`);
  const installer=await readFile('supabase/setup_v1.3.sql','utf8');
  await db.exec(installer.split('-- Transaction flow audit remediation.')[0].replace('create extension if not exists "pgcrypto";',''));
  const patch=await readFile('supabase/migrations/20261209_transaction_flow_hardening.sql','utf8');
  await db.exec(patch);await db.exec(patch);
  const references=await readFile('supabase/migrations/20261209_transaction_reference_keys.sql','utf8');await db.exec(references);await db.exec(references);
  const publication=await readFile('supabase/migrations/20261210_studio_publish_transaction.sql','utf8');await db.exec(publication);await db.exec(publication);
  const rpc=(await db.query<{body:string}>("select pg_get_functiondef('public.atelier_mutate(jsonb)'::regprocedure) as body")).rows[0].body;
  assert.equal(rpc.split('perform pg_advisory_xact_lock(728314901)').length-1,1);
  const owner=crypto.randomUUID(),staff=crypto.randomUUID(),customer=crypto.randomUUID(),other=crypto.randomUUID(),design=crypto.randomUUID(),item=crypto.randomUUID();
  for(const [id,role] of [[owner,'owner'],[staff,'staff'],[customer,'customer'],[other,'customer']]){
   await db.query('insert into auth.users(id,email) values($1,$2)',[id,`${id}@example.invalid`]);
   await db.query('update profiles set role=$1::public.user_role where id=$2',[role,id]);
  }
  await db.query("insert into designs(id,name,category,description,base_price,fabric,is_published,available_sizes) values($1,'Audit Jersey','Jersey','Transaction audit garment',100,'Cotton',true,array['M'])",[design]);
  await db.query("insert into inventory_items(id,sku,name,category,unit,reorder_level,default_cost,is_active) values($1,'AUDIT','Audit fabric','Fabric','meter',1,10,true)",[item]);
  const as=async(id=owner,aal='aal2')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({sub:id,aal})]);await db.exec('set role authenticated');};
  const run=(command:object)=>db.query('select atelier_mutate($1::jsonb)',[JSON.stringify(command)]);
  const order=()=>({type:'order.create',id:crypto.randomUUID(),customer_id:'',customerName:'Audit Customer',phone:'09123456789',design_id:design,size:'M',quantity:1,jersey_details:[{size:'M',surname:'Audit',jersey_number:'7',sex:'unisex'}],measurement_profile_id:null,due_date:'2099-12-31',notes:'',custom:null,method:'shop',simulate:false});
  const payment=(order_id:string)=>({type:'payment.record',id:crypto.randomUUID(),order_id,amount:100,method:'bank',reference:crypto.randomUUID(),status:'paid',provider:'manual'});
  const stock=(transaction_type='purchase',order_id:string|null=null)=>({type:'stock.record',id:crypto.randomUUID(),inventory_item_id:item,order_id,quantity:5,transaction_type,unit_cost:10,notes:'Audit stock'});

  await t.test('customers cannot forge approval, generated output or another requester on a design brief',async()=>{
   await as(customer,'aal1');
   await assert.rejects(db.query("insert into custom_design_requests(requester_id,name,category,description,status) values($1,'Forged brief','Jersey','Forged approval','approved')",[customer]),/permission denied|submitted|approval/i);
   await assert.rejects(db.query("insert into custom_design_requests(requester_id,name,category,description,generated_image_path) values($1,'Forged artwork','Jersey','Forged generated output','private/source.png')",[customer]),/permission denied|submitted|approval/i);
   await assert.rejects(db.query("insert into custom_design_requests(requester_id,name,category,description) values($1,'Other brief','Jersey','Forged requester')",[other]),/row-level security/);
   await db.query("insert into custom_design_requests(requester_id,name,category,description) values($1,'Valid brief','Jersey','Normal submitted customer brief')",[customer]);
  });
  await t.test('refunding an active order blocks every further production stage until repaid',async()=>{
   await as();const o=order();await run(o);const p=payment(o.id);await run(p);
   await run({type:'order.status',id:o.id,status:'payment_received',notes:''});
   await run({...p,id:crypto.randomUUID(),status:'refunded',reference:crypto.randomUUID()});
   await assert.rejects(run({type:'order.status',id:o.id,status:'measurements_confirmed',notes:''}),/outstanding payment/);
   await run({...p,id:crypto.randomUUID(),reference:crypto.randomUUID()});
   await run({type:'order.status',id:o.id,status:'measurements_confirmed',notes:''});
  });
  await t.test('retry IDs accept identical requests and reject changed payment, stock and order payloads',async()=>{
   await as();const o=order();await run(o);await run(o);
   await assert.rejects(run({...o,quantity:2,jersey_details:[...o.jersey_details,...o.jersey_details]}),/Request ID|retry/i);
   const p=payment(o.id);await run(p);await run(p);
   await assert.rejects(run({...p,amount:1}),/Request ID|retry/i);
   const s=stock();await run(s);await run(s);
   await assert.rejects(run({...s,quantity:100}),/Request ID|retry/i);
   await as(staff);await assert.rejects(run(p),/Request ID|retry/i);
  });
  await t.test('a paid receipt or refund reference cannot be credited twice under fresh request IDs',async()=>{
   await as();const o=order();await run(o);const p={...payment(o.id),amount:40};await run(p);
   await assert.rejects(run({...p,id:crypto.randomUUID(),reference:''}),/verified.*reference/i);
   await assert.rejects(run({...p,id:crypto.randomUUID(),reference:`  ${p.reference.toUpperCase()}  `}),/reference.*already|already.*reference/i);
   await assert.rejects(run({...p,id:crypto.randomUUID(),reference:`\t${p.reference}\n`}),/reference.*already|already.*reference/i);
   const refund={...p,id:crypto.randomUUID(),status:'refunded',amount:10};await run(refund);
   await assert.rejects(run({...refund,id:crypto.randomUUID()}),/reference.*already|already.*reference/i);
  });
  await t.test('staff cannot transfer a customer account link and expose order history',async()=>{
   await as(customer,'aal1');const o=order();await run(o);
   await as(staff);const c=(await db.query<{id:string}>('select customer_id as id from orders where id=$1',[o.id])).rows[0];
   const change={type:'customer.save',data:{id:c.id,full_name:'Audit Customer',phone:'09123456789',email:'',address:'',auth_user_id:other}};
   await assert.rejects(run(change),/account link.*MFA|MFA.*account link/i);
   await as(owner,'aal1');await assert.rejects(run(change),/account link.*MFA|MFA.*account link/i);
   await as();await run(change);
  });
  await t.test('inventory returns need consumed stock, and ledger units cannot silently change',async()=>{
   await as();const o=order();await run(o);await run(stock());
   await assert.rejects(run(stock('return',o.id)),/consumed|return/i);
   await run({...stock('reserve',o.id),quantity:2});await run({...stock('consume',o.id),quantity:2});
   await run({...stock('return',o.id),quantity:1});
   await assert.rejects(run({...stock('return',o.id),quantity:2}),/consumed|return/i);
   await assert.rejects(run({...stock(),quantity:0.0001}),/decimal|quantity/i);
   await assert.rejects(run({type:'inventory.save',data:{id:item,sku:'AUDIT',name:'Audit fabric',category:'Fabric',unit:'roll',reorder_level:1,default_cost:10,supplier_id:null,is_active:true}}),/unit.*ledger|ledger.*unit/i);
   await db.exec('reset role');await db.query('update inventory_items set is_active=false where id=$1',[item]);await as();
   await run({...stock('return',o.id),quantity:1});
   await assert.rejects(run(stock()),/active inventory/);
   await db.exec('reset role');await db.query('update inventory_items set is_active=true where id=$1',[item]);await as();
  });
  await t.test('fitting IDs cannot move history between orders',async()=>{
   await as();const first=order(),second=order();await run(first);await run(second);
   const fitting={type:'fitting.save',data:{id:crypto.randomUUID(),order_id:first.id,scheduled_at:'2099-12-01T09:00:00Z',status:'scheduled',notes:'',adjustment_notes:''}};
   await run(fitting);await assert.rejects(run({...fitting,data:{...fitting.data,order_id:second.id}}),/fitting.*order|order.*fitting/i);
  });
  await t.test('null revision tokens cannot bypass Studio optimistic locking or publication',async()=>{
   await as();const atlas=crypto.randomUUID(),draft=crypto.randomUUID(),doc=createStudioDocument();
   await db.exec('reset role');await db.query("insert into studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values($1,$2,$3,'atlas','image/png',100,2048,2048)",[atlas,owner,`${owner}/${atlas}.png`]);await as();
   await db.query('select studio_save($1,0,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'draft']);
   await assert.rejects(db.query('select studio_save($1,null,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'draft']),/Revision/);
   await db.query('select studio_save($1,1,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'submitted']);
   await db.query('select studio_save($1,2,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'approved']);
   const outputs=Object.fromEntries(['male','female'].flatMap(sex=>['XS','S','M','L','XL','XXL'].map(size=>[`${sex}_${size}`,`/api/studio/assets/${atlas}`])));
   await assert.rejects(db.query('select studio_variant_atlases($1,null,$2::jsonb)',[draft,JSON.stringify(outputs)]),/Revision/);
   await db.query('select studio_variant_atlases($1,3,$2::jsonb)',[draft,JSON.stringify(outputs)]);
   await assert.rejects(db.query("select studio_publish($1,null,100,'Cotton','Invalid stale publish')",[draft]),/Revision/);
   await db.query("select studio_publish($1,3,100,'Cotton','Valid reviewed publication')",[draft]);
  });
  await t.test('publication validates direct inputs and rolls prepared outputs back on failure',async()=>{
   await as();const atlas=crypto.randomUUID(),draft=crypto.randomUUID(),doc=createStudioDocument();
   await db.exec('reset role');await db.query("insert into studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values($1,$2,$3,'atlas','image/png',100,2048,2048)",[atlas,owner,`${owner}/${atlas}.png`]);await as();
   for(const [revision,status] of [[0,'draft'],[1,'submitted'],[2,'approved']])await db.query('select studio_save($1,$2,$3::jsonb,$4,$5)',[draft,revision,JSON.stringify(doc),atlas,status]);
   const outputs=Object.fromEntries(['male','female'].flatMap(sex=>['XS','S','M','L','XL','XXL'].map(size=>[`${sex}_${size}`,`/api/studio/assets/${atlas}`])));
   const publish=(price:unknown,fabric:unknown,description:unknown)=>db.query('select studio_publish_prepared($1,3,$2,$3,$4,$5::jsonb) as id',[draft,price,fabric,description,JSON.stringify(outputs)]);
   for(const values of [[100,null,'Valid description'],[100,'  ','Valid description'],[100,'Cotton','          '],[0,'Cotton','Valid description'],[100.001,'Cotton','Valid description']])await assert.rejects(publish(...values as [unknown,unknown,unknown]),/publication metadata/);
   const unchanged=(await db.query<{status:string;variant_atlases:object}>('select status,variant_atlases from studio_drafts where id=$1',[draft])).rows[0];
   assert.equal(unchanged.status,'approved');assert.deepEqual(unchanged.variant_atlases,{});
   const result=await publish(100,'Cotton','Valid atomic publication');assert.equal(result.rows.length,1);
   await assert.rejects(publish(100,'Cotton','Duplicate atomic publication'),/Approve current revision/);
  });
 }finally{await db.close();}
});
