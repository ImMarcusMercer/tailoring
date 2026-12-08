import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createStudioDocument} from '../lib/studio-document';

test('anonymous catalog/assets are published-only, while designer remains subject to customer ownership and MFA rules',async()=>{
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
  await db.exec((await readFile('supabase/setup_v1.3.sql','utf8')).replace('create extension if not exists "pgcrypto";',''));
  const owner=crypto.randomUUID(),designer=crypto.randomUUID(),published=crypto.randomUUID(),hidden=crypto.randomUUID();
  const atlas=crypto.randomUUID(),variant=crypto.randomUUID(),original=crypto.randomUUID(),hiddenAtlas=crypto.randomUUID(),designerAtlas=crypto.randomUUID();
  for(const [id,role] of [[owner,'owner'],[designer,'designer']]){await db.query('insert into auth.users(id,email) values($1,$2)',[id,`${id}@example.invalid`]);await db.query('update profiles set role=$1::public.user_role where id=$2',[role,id]);}
  for(const [id,kind,person] of [[atlas,'atlas',owner],[variant,'atlas',owner],[original,'source',owner],[hiddenAtlas,'atlas',owner],[designerAtlas,'atlas',designer]])await db.query('insert into studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values($1,$2,$3,$4,$5,100,2048,2048)',[id,person,`${person}/${id}.png`,kind,'image/png']);
  const snapshot={draftId:'private-draft-id',revision:3,templateVersion:'retail-panels-v2-uv1',category:'Jersey',atlasUrl:`/api/studio/assets/${atlas}`,variantAtlases:{female_M:`/api/studio/assets/${variant}`},document:{secret:'private-source-document'}};
  await db.query("insert into designs(id,name,category,description,base_price,fabric,available_sizes,front_asset_path,back_asset_path,model_asset_path,is_published,studio_snapshot) values($1,'Public design','Jersey','Published artwork for guest preview',100,'Cotton',array['M'],$2,$2,$3,true,$4::jsonb),($5,'Hidden design','Jersey','Private unreleased design',100,'Cotton',array['M'],$6,$6,null,false,$7::jsonb)",[published,`asset://design-assets/${owner}/published.png`,`asset://garment-models/${owner}/published.glb`,JSON.stringify(snapshot),hidden,`asset://design-assets/${owner}/hidden.png`,JSON.stringify({...snapshot,atlasUrl:`/api/studio/assets/${hiddenAtlas}`,variantAtlases:{}})]);
  for(const [bucket,name] of [['design-assets',`${owner}/published.png`],['design-assets',`${owner}/hidden.png`],['garment-models',`${owner}/published.glb`],...[[atlas],[variant],[original],[hiddenAtlas]].map(([id])=>['studio-private',`${owner}/${id}.png`])])await db.query('insert into storage.objects(bucket_id,name) values($1,$2)',[bucket,name]);
  await db.query('insert into design_reviews(design_id,author_id,rating,comment,is_visible) values($1,$2,5,$3,true),($4,$2,1,$5,true)',[published,owner,'Public review',hidden,'Hidden product review']);
  await db.exec("select set_config('request.jwt.claim.sub','',false);set role anon");
  const visible=(await db.query<{data:{designs:Record<string,unknown>[];reviews:unknown[]}}>('select guest_catalog() as data')).rows[0].data;
  assert.equal(visible.designs.length,1);assert.equal(visible.reviews.length,1);assert.equal(visible.designs[0].created_by,undefined);
  assert.doesNotMatch(JSON.stringify(visible),/private-draft-id|private-source-document|Hidden design|Hidden product review|author_id/);
  for(const table of ['profiles','orders','studio_drafts','studio_assets','designs'])await assert.rejects(db.query(`select * from public.${table}`),/permission denied/);
  // Supabase projects may have broader default table grants; RLS must still
  // hide every application row from anon outside the curated catalog RPC.
  await db.exec('reset role;grant select on all tables in schema public to anon;set role anon');
  for(const table of ['profiles','orders','studio_drafts','studio_assets','designs'])assert.equal((await db.query(`select * from public.${table}`)).rows.length,0);
  for(const [id,allowed] of [[atlas,true],[variant,true],[original,false],[hiddenAtlas,false]] as const){const data=(await db.query<{data:unknown}>('select guest_studio_asset($1) as data',[id])).rows[0].data;assert.equal(Boolean(data),allowed);}
  assert.equal((await db.query('select * from storage.objects')).rows.length,4);
  await assert.rejects(db.query("select atelier_mutate('{\"type\":\"order.status\"}'::jsonb)"),/permission denied/);
  await assert.rejects(db.query("insert into storage.objects(bucket_id,name) values('studio-private','forbidden.png')"),/permission denied/);
  await db.exec('reset role');await db.query('update designs set is_published=false where id=$1',[published]);await db.exec('set role anon');
  assert.equal((await db.query('select * from storage.objects')).rows.length,0);assert.equal((await db.query<{data:{designs:unknown[]}}>('select guest_catalog() as data')).rows[0].data.designs.length,0);

  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[designer,JSON.stringify({sub:designer,aal:'aal2'})]);await db.exec('set role authenticated');
  assert.equal((await db.query<{role:string}>('select private.current_role()::text as role')).rows[0].role,'customer');
  for(const type of ['customer.save','order.status','payment.record','stock.record'])await assert.rejects(db.query('select atelier_mutate($1::jsonb)',[JSON.stringify({type})]),/Staff access/);
  await assert.rejects(db.query('select atelier_mutate($1::jsonb)',[JSON.stringify({type:'design.save'})]),/Administrator/);
  await assert.rejects(db.query('select atelier_mutate($1::jsonb)',[JSON.stringify({type:'profile.role',id:owner,role:'owner'})]),/owner/i);
  await assert.rejects(db.query("update profiles set role='owner' where id=$1",[designer]),/permission denied/);
  assert.equal((await db.query('select * from profiles')).rows.length,1);
  const draft=crypto.randomUUID(),doc=createStudioDocument();
  await db.query('select studio_save($1,0,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),designerAtlas,'draft']);
  await db.query('select studio_save($1,1,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),designerAtlas,'submitted']);
  await assert.rejects(db.query('select studio_save($1,2,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),designerAtlas,'approved']),/Admin MFA/);
  await assert.rejects(db.query('select studio_publish($1,2,100,$2,$3)',[draft,'Cotton','Pending designer cannot publish']),/Admin MFA/);
  // Existing reviewers retain their workflow and MFA requirement after the
  // compatibility change; a newly published draft becomes guest-visible.
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[owner,JSON.stringify({sub:owner,aal:'aal1'})]);await db.exec('set role authenticated');
  await assert.rejects(db.query('select studio_save($1,2,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'approved']),/access denied|MFA/);
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:owner,aal:'aal2'})]);
  await db.query('select studio_save($1,2,$2::jsonb,$3,$4)',[draft,JSON.stringify(doc),atlas,'approved']);
  const variants=Object.fromEntries(['male','female'].flatMap(sex=>['XS','S','M','L','XL','XXL'].map(size=>[`${sex}_${size}`,`/api/studio/assets/${atlas}`])));
  await db.query('select studio_variant_atlases($1,3,$2::jsonb)',[draft,JSON.stringify(variants)]);
  const newDesign=(await db.query<{id:string}>('select studio_publish($1,3,100,$2,$3) as id',[draft,'Cotton','Approved by the owner for public catalog browsing'])).rows[0].id;
  await db.exec("reset role;select set_config('request.jwt.claim.sub','',false);set role anon");
  assert.equal((await db.query<{data:{designs:{id:string}[]}}>('select guest_catalog() as data')).rows[0].data.designs[0].id,newDesign);
  await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[designer,JSON.stringify({sub:designer,aal:'aal1'})]);await db.exec('set role authenticated');
  const order=crypto.randomUUID();await db.query('select atelier_mutate($1::jsonb)',[JSON.stringify({type:'order.create',id:order,customer_id:'',customerName:'Designer personal order',phone:'09123456789',design_id:newDesign,size:'M',quantity:1,jersey_details:[{size:'M',surname:'Design',jersey_number:'1',sex:'female'}],measurement_profile_id:null,due_date:'2099-12-31',notes:'',custom:null,method:'shop',simulate:false})]);
  assert.equal((await db.query('select id from orders where id=$1',[order])).rows.length,1);
  assert.equal((await db.query<{id:string}>('select auth_user_id as id from customers')).rows[0].id,designer);
 }finally{await db.close();}
});
