import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createStudioDocument} from '../lib/studio-document';

test('approved roles enforce assignment ownership, source isolation and refund approvals in the database',async t=>{
 const db=new PGlite();try{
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
  await db.exec(installer.split('-- Approved role boundaries.')[0].replace('create extension if not exists "pgcrypto";',''));
  const patch=await readFile('supabase/migrations/20261211_approved_role_boundaries.sql','utf8');await db.exec(patch);await db.exec(patch);
  const owner=crypto.randomUUID(),customer=crypto.randomUUID(),designer=crypto.randomUUID(),secondDesigner=crypto.randomUUID(),staff=crypto.randomUUID(),secondStaff=crypto.randomUUID();
  for(const [id,role] of [[owner,'owner'],[customer,'customer'],[designer,'designer'],[secondDesigner,'designer'],[staff,'staff'],[secondStaff,'staff']]){await db.query('insert into auth.users(id,email) values($1,$2)',[id,`${id}@example.invalid`]);await db.query('update profiles set role=$1::public.user_role where id=$2',[role,id]);}
  const as=async(id=owner,aal='aal2')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[id,JSON.stringify({sub:id,aal})]);await db.exec('set role authenticated');};
  const run=(command:object)=>db.query('select atelier_mutate($1::jsonb)',[JSON.stringify(command)]);
  const draft=crypto.randomUUID(),request=crypto.randomUUID(),source=crypto.randomUUID(),privateSource=crypto.randomUUID(),customerAtlas=crypto.randomUUID(),designerAtlas=crypto.randomUUID(),designerSource=crypto.randomUUID(),ownerAtlas=crypto.randomUUID();
  for(const [id,person,kind] of [[source,customer,'source'],[privateSource,customer,'source'],[customerAtlas,customer,'atlas'],[designerAtlas,designer,'atlas'],[designerSource,designer,'source'],[ownerAtlas,owner,'atlas']])await db.query("insert into studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values($1,$2,$3,$4,'image/png',100,64,64)",[id,person,`${person}/${id}.png`,kind]);
  const doc=createStudioDocument();doc.requestId=request;doc.sources=[{id:source,name:'Customer original',url:`/api/studio/assets/${source}`,originalUrl:`/api/studio/assets/${source}`,width:64,height:64,provenance:'uploaded'}];
  const save=(id:string,revision:number,document:object,atlas:string,status='draft')=>db.query('select studio_save($1,$2,$3::jsonb,$4,$5)',[id,revision,JSON.stringify(document),atlas,status]);
  await as(customer,'aal1');await db.query("insert into custom_design_requests(id,requester_id,name,category,description) values($1,$2,'Customer brief','Jersey','Private customer specifications')",[request,customer]);await save(draft,0,doc,customerAtlas);
  await t.test('designers cannot self-assign or read unassigned work',async()=>{
   await as(designer);assert.equal((await db.query('select * from studio_drafts where id=$1',[draft])).rows.length,0);
   assert.equal((await db.query('select * from studio_assets where id=$1',[source])).rows.length,0);
   await assert.rejects(db.query('select studio_assign($1,$2,$3)',[draft,designer,'Forged assignment']),/Administrator MFA/);
   await assert.rejects(save(draft,1,doc,designerAtlas),/Draft access denied/);
   await as(owner,'aal1');await assert.rejects(db.query('select studio_assign($1,$2,$3)',[draft,designer,'Needs MFA']),/Administrator MFA/);
  });
  await t.test('an assigned designer edits the customer job without gaining operational or unrelated source access',async()=>{
   await as();await db.query('select studio_assign($1,$2,$3)',[draft,designer,'Use the customer original; red accents.']);
   await as(designer,'aal1');
   assert.equal((await db.query('select * from studio_drafts where id=$1',[draft])).rows.length,1);
   for(const id of [source,customerAtlas])assert.equal((await db.query('select * from studio_assets where id=$1',[id])).rows.length,1);
   assert.equal((await db.query('select * from studio_assets where id=$1',[privateSource])).rows.length,0);
   assert.equal((await db.query('select * from custom_design_requests where id=$1',[request])).rows.length,1);
   for(const table of ['customers','orders','payments','inventory_items','refund_requests'])assert.equal((await db.query(`select * from ${table}`)).rows.length,0);
   await save(draft,1,{...doc,name:'Designer revision'},designerAtlas);
   const saved=(await db.query<{owner_id:string;assigned_designer_id:string}>('select owner_id,assigned_designer_id from studio_drafts where id=$1',[draft])).rows[0];assert.equal(saved.owner_id,customer);assert.equal(saved.assigned_designer_id,designer);
   await assert.rejects(save(crypto.randomUUID(),0,doc,designerAtlas),/Request ownership|Source ownership/);
   await assert.rejects(save(crypto.randomUUID(),0,{...doc,requestId:undefined},designerAtlas),/Source ownership/);
   await save(draft,2,{...doc,sources:[...doc.sources,{id:designerSource,name:'Designer source',url:`/api/studio/assets/${designerSource}`,originalUrl:`/api/studio/assets/${designerSource}`,width:64,height:64}]},designerAtlas,'submitted');
   await assert.rejects(save(draft,3,doc,designerAtlas,'approved'),/Admin MFA/);
   await assert.rejects(db.query("select studio_publish($1,3,100,'Cotton','No designer publishing')",[draft]),/Admin MFA/);
  });
  await t.test('customer ownership survives designer changes, and reassignment/revocation removes previous job access',async()=>{
   await as(customer,'aal1');assert.equal((await db.query('select * from studio_assets where id=$1',[designerAtlas])).rows.length,1);assert.equal((await db.query('select * from studio_assets where id=$1',[designerSource])).rows.length,1);
   await as();await db.query('select studio_assign($1,$2,$3)',[draft,secondDesigner,'New assignment']);
   await as(designer);assert.equal((await db.query('select * from studio_drafts where id=$1',[draft])).rows.length,0);assert.equal((await db.query('select * from studio_assets where id=$1',[source])).rows.length,0);assert.equal((await db.query('select * from studio_revisions where draft_id=$1',[draft])).rows.length,0);
   await assert.rejects(save(draft,3,doc,designerAtlas),/Draft access denied/);
   await as();await db.query('select studio_assign($1,null,$2)',[draft,'Assignment revoked']);
   await as(secondDesigner);assert.equal((await db.query('select * from studio_drafts where id=$1',[draft])).rows.length,0);
   await as();await save(draft,3,doc,ownerAtlas,'rejected');
   await as(customer,'aal1');await save(draft,4,doc,customerAtlas);
  });

  const design=crypto.randomUUID(),order=crypto.randomUUID();await db.exec('reset role');await db.query("insert into designs(id,name,category,description,base_price,fabric,is_published,available_sizes) values($1,'Refund fixture','Jersey','Approved role refund fixture',100,'Cotton',true,array['M'])",[design]);await as();
  await run({type:'order.create',id:order,customer_id:'',customerName:'Refund customer',phone:'00000000000',design_id:design,size:'M',quantity:1,jersey_details:[{size:'M',surname:'Audit',jersey_number:'1',sex:'unisex'}],measurement_profile_id:null,due_date:'2099-12-31',notes:'',custom:null,method:'shop',simulate:false});
  await run({type:'payment.record',id:crypto.randomUUID(),order_id:order,amount:100,method:'shop',reference:'INITIAL',status:'paid',provider:'manual'});
  const approval=crypto.randomUUID(),refund={type:'payment.record',id:crypto.randomUUID(),order_id:order,amount:60,method:'shop',reference:'REFUND',status:'refunded',provider:'manual',refund_request_id:approval};
  const requestRefund={type:'refund.request',id:approval,order_id:order,amount:60,method:'shop',reason:'Customer cancellation'};
  await t.test('staff request approval; customers and designers cannot request or approve shop refunds',async()=>{
   for(const person of [customer,designer]){await as(person);await assert.rejects(run(requestRefund),/Staff/);await assert.rejects(run({type:'refund.review',id:approval,decision:'approved',note:''}),/Staff|Administrator/);}
   await as(staff);await assert.rejects(run({...refund,refund_request_id:null}),/Administrator approval/);await run(requestRefund);await run(requestRefund);
   await assert.rejects(run({...requestRefund,reason:'Changed refund request'}),/Request ID/);
   await assert.rejects(run(refund),/matching unused/);
   await assert.rejects(run({type:'refund.review',id:approval,decision:'approved',note:''}),/Administrator MFA/);
   await as(owner,'aal1');await assert.rejects(run({type:'refund.review',id:approval,decision:'approved',note:''}),/Administrator MFA/);
  });
  await t.test('a refund approval binds requester, order, method and amount and is consumed exactly once',async()=>{
   await as();await run({type:'refund.review',id:approval,decision:'approved',note:'Verified cancellation'});
   await as(secondStaff);assert.equal((await db.query('select * from refund_requests')).rows.length,0);await assert.rejects(run(refund),/matching unused/);
   await as(staff);await assert.rejects(run({...refund,amount:61}),/matching unused/);await assert.rejects(run({...refund,method:'bank'}),/matching unused/);
   await run(refund);await run(refund);
   const recorded=(await db.query<{status:string;payment_id:string}>('select status,payment_id from refund_requests where id=$1',[approval])).rows[0];assert.equal(recorded.status,'recorded');assert.ok(recorded.payment_id);
   await assert.rejects(run({...refund,id:crypto.randomUUID(),reference:'SECOND-REFUND'}),/matching unused/);
   await assert.rejects(db.query("update refund_requests set status='approved' where id=$1",[approval]),/permission denied/);
  });
  await t.test('competing approvals cannot overallocate receipts; approvals can be revoked with an audit reason',async()=>{
   const first=crypto.randomUUID(),second=crypto.randomUUID();await as(staff);
   for(const id of [first,second])await run({...requestRefund,id,amount:30});
   await as();await run({type:'refund.review',id:first,decision:'approved',note:''});
   await assert.rejects(run({type:'refund.review',id:second,decision:'approved',note:''}),/unallocated/);
   await assert.rejects(run({...refund,id:crypto.randomUUID(),amount:20,refund_request_id:null,reference:'ADMIN'}),/allocated/);
   await run({type:'refund.review',id:first,decision:'rejected',note:'Customer revised the request'});
   await run({type:'refund.review',id:second,decision:'approved',note:''});
   await as(owner,'aal1');await assert.rejects(run({...refund,id:crypto.randomUUID(),amount:5,refund_request_id:null,reference:'ADMIN'}),/MFA/);
   await as();await run({...refund,id:crypto.randomUUID(),amount:5,refund_request_id:null,reference:'ADMIN'});
   await as(staff);await run({...refund,id:crypto.randomUUID(),amount:30,refund_request_id:second,reference:'FINAL'});
  });
 }finally{await db.close();}
});
