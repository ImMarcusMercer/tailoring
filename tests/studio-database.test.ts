import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createStudioDocument } from '../lib/studio-document';
test('studio RLS, revisions, MFA approval, private originals, publishing and pinned order snapshot', async () => {
    const db = new PGlite();
    try {
        await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema private;create schema storage;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
create type public.user_role as enum ('owner','admin','staff','customer');create table public.profiles(id uuid primary key,role public.user_role);create function private.current_role() returns public.user_role language sql stable security definer as $$select role from public.profiles where id=auth.uid()$$;
create table public.designs(id uuid primary key default gen_random_uuid(),name text,category text,description text,base_price numeric,fabric text,front_asset_path text,back_asset_path text,is_published boolean,created_by uuid);
create table public.custom_design_requests(id uuid primary key,requester_id uuid,status text);
create table public.customers(id uuid primary key,auth_user_id uuid);create table public.orders(id uuid primary key,customer_id uuid);create table public.order_items(id uuid primary key,order_id uuid,design_id uuid);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text);alter table storage.objects enable row level security;create function storage.foldername(name text) returns text[] language sql as $$select string_to_array(name,'/')$$;
grant usage on schema public,private,auth,storage to authenticated;grant select on public.profiles,public.designs,public.customers,public.orders,public.order_items to authenticated;`);
        await db.exec(await readFile('supabase/migrations/20261203_design_studio.sql', 'utf8'));
        const customer = crypto.randomUUID(), other = crypto.randomUUID(), admin = crypto.randomUUID(), draft = crypto.randomUUID(), source = crypto.randomUUID(), atlas = crypto.randomUUID(), adminAtlas = crypto.randomUUID(), adminSource=crypto.randomUUID(), requestId=crypto.randomUUID();
        await db.query('insert into profiles values($1,$2),($3,$4),($5,$6)', [customer, 'customer', other, 'customer', admin, 'admin']);
        await db.query('insert into custom_design_requests values($1,$2,$3)',[requestId,customer,'submitted']);
        await db.exec('grant select on public.custom_design_requests to authenticated');
        for (const [id, owner, kind] of [[source, customer, 'source'], [atlas, customer, 'atlas'], [adminAtlas, admin, 'atlas'], [adminSource, admin, 'source']])
            await db.query('insert into studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values($1,$2,$3,$4,$5,100,2048,2048)', [id, owner, `${owner}/${id}.png`, kind, 'image/png']);
        const login = async (id: string, aal = 'aal1') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)", [id, JSON.stringify({ aal })]); await db.exec('set role authenticated'); };
        // Reproduce the real enum failure, then apply the additive fix.
        await login(admin,'aal2');
        await assert.rejects(db.query('select studio_variant_atlases($1,0,$2::jsonb)',[draft,'{}']),/invalid input value for enum user_role/);
        await assert.rejects(db.query('select studio_publish($1,0,500,$2,$3)',[draft,'Cotton','Enum regression reproduction']),/invalid input value for enum user_role/);
        await db.exec('reset role');
        await db.exec(await readFile('supabase/migrations/20261204_studio_publish_role_fix.sql','utf8'));
        for(const actor of [customer,crypto.randomUUID()]){
            await login(actor,'aal2');
            await assert.rejects(db.query('select studio_variant_atlases($1,0,$2::jsonb)',[draft,'{}']),/MFA/);
            await assert.rejects(db.query('select studio_publish($1,0,500,$2,$3)',[draft,'Cotton','Unauthorized publication must fail']),/MFA/);
        }
        const doc = createStudioDocument();
        doc.requestId=requestId;
        doc.sources = [{ id: crypto.randomUUID(), name: 'logo', url: `/api/studio/assets/${source}`, originalUrl: `/api/studio/assets/${source}`, width: 2048, height: 2048, provenance: 'uploaded' }];
        doc.layers=[{id:crypto.randomUUID(),name:'Native star',purpose:'overlay',type:'shape',shape:'star',color:'#1f6f5f',panel:'front',x:.5,y:.4,widthCm:8,heightCm:8,text:'',rotation:0,opacity:1,visible:true,locked:false,fit:'contain',font:'Noto Sans'}];
        doc.pattern={...doc.pattern,preset:'checker',color:'#1f6f5f',sourceId:doc.sources[0].id};
        const save = async (rev: number, status: string, asset = atlas, document = doc) => db.query('select public.studio_save($1,$2,$3::jsonb,$4,$5,$6) as draft', [draft, rev, JSON.stringify(document), asset, status, 'Reviewed']);
        await login(customer);
        await save(0, 'draft');
        const stored=(await db.query<{document:typeof doc}>('select document from studio_drafts where id=$1',[draft])).rows[0].document;
        assert.equal(stored.layers[0].shape,'star');assert.equal(stored.pattern.preset,'checker');assert.equal(stored.pattern.color,'#1f6f5f');
        await assert.rejects(save(0, 'draft'), /Revision conflict/);
        await assert.rejects(save(1, 'approved'), /MFA/);
        await save(1, 'submitted');
        assert.equal((await db.query<{status:string}>('select status from custom_design_requests')).rows[0].status,'artwork_review');
        await login(other);
        assert.equal((await db.query('select * from studio_drafts')).rows.length, 0);
        assert.equal((await db.query('select * from studio_assets')).rows.length, 0);
        await assert.rejects(save(2, 'draft'), /access denied/);
        await assert.rejects(db.query('update studio_drafts set status=$1', ['approved']), /permission denied/);
        await login(admin);
        await assert.rejects(save(2, 'approved', adminAtlas), /access denied|MFA/);
        await db.query("select set_config('request.jwt.claims','{}',false)");
        await assert.rejects(save(2,'approved',adminAtlas),/access denied|MFA/);
        await assert.rejects(db.query('select studio_publish($1,2,500,$2,$3)',[draft,'Cotton','Unverified session must fail']),/MFA/);
        await login(admin, 'aal2');
        doc.sources.push({id:crypto.randomUUID(),name:'Admin-refined logo',url:`/api/studio/assets/${adminSource}`,originalUrl:`/api/studio/assets/${adminSource}`,width:2048,height:2048,provenance:'uploaded'});
        await save(2, 'approved', adminAtlas);
        await login(customer);
        assert.ok((await db.query<{id:string}>('select id from studio_assets')).rows.some(r=>r.id===adminSource));
        await login(admin,'aal2');
        const outputs=Object.fromEntries(['male','female'].flatMap(fit=>['XS','S','M','L','XL','XXL'].map(size=>[fit+'_'+size,'/api/studio/assets/'+adminAtlas])));
        await db.query('select studio_variant_atlases($1,3,$2::jsonb)',[draft,JSON.stringify(outputs)]);
        // Exercise the reported owner-account publication path as an enum too.
        await db.exec('reset role');await db.query("update profiles set role='owner' where id=$1",[admin]);
        await login(admin,'aal1');
        await assert.rejects(db.query('select studio_variant_atlases($1,3,$2::jsonb)',[draft,JSON.stringify(outputs)]),/MFA/);
        await assert.rejects(db.query('select studio_publish($1,3,500,$2,$3)',[draft,'Cotton','Owner without MFA must fail']),/MFA/);
        await login(admin,'aal2');
        await db.query('select studio_variant_atlases($1,3,$2::jsonb)',[draft,JSON.stringify(outputs)]);
        const published = await db.query<{
            id: string;
        }>('select studio_publish($1,3,500,$2,$3) as id', [draft, 'Cotton', 'Verified studio catalog design']);
        const design = published.rows[0].id;
        await login(other);
        const visible = (await db.query<{
            id: string;
        }>('select id from studio_assets')).rows.map(r => r.id);
        assert.deepEqual(visible, [adminAtlas]);
        assert.equal((await db.query('select * from studio_revisions')).rows.length, 0);
        await db.exec('reset role');
        const cust = crypto.randomUUID(), order = crypto.randomUUID();
        await db.query('insert into customers values($1,$2)', [cust, other]);
        await db.query('insert into orders values($1,$2)', [order, cust]);
        await db.query('insert into order_items values($1,$2,$3)', [crypto.randomUUID(), order, design]);
        const snapshot = (await db.query<{
            studio_snapshot: unknown;
        }>('select studio_snapshot from order_items')).rows[0].studio_snapshot;
        assert.ok(snapshot);
        await db.query('update designs set is_published=false');
        await login(other);
        assert.deepEqual((await db.query<{
            id: string;
        }>('select id from studio_assets')).rows.map(r => r.id), [adminAtlas]);
        await db.exec('reset role');
        assert.deepEqual((await db.query<{
            studio_snapshot: unknown;
        }>('select studio_snapshot from order_items')).rows[0].studio_snapshot, snapshot);
        // Apply to a populated database: published catalog and pinned orders survive.
        await db.exec(await readFile('supabase/migrations/20261204_studio_garment_additions.sql','utf8'));
        assert.deepEqual((await db.query<{studio_snapshot:unknown}>('select studio_snapshot from order_items')).rows[0].studio_snapshot,snapshot);
        await login(customer);
        for (const category of ['Sleeveless Jersey','Shorts'] as const) {
            const next=createStudioDocument(category); next.mode='B';
            const id=crypto.randomUUID();
            const submit=()=>db.query('select studio_save($1,0,$2::jsonb,$3,$4)',[id,JSON.stringify(next),atlas,'submitted']);
            await assert.rejects(submit(),/Confirm missing panel/);
            next.confirmedBlankPanels=category==='Shorts'?['front','back','waistband']:['front','back','collar'];
            await submit();
            await login(other);
            await assert.rejects(db.query('select studio_save($1,1,$2::jsonb,$3,$4)',[id,JSON.stringify(next),atlas,'draft']),/access denied/);
            await login(customer);
        }
        // New female-only styles remain private, reviewed, fitted and pinned to orders.
        await db.exec('reset role');
        await db.exec(await readFile('supabase/migrations/20261204_studio_style_variants.sql','utf8'));
        assert.deepEqual((await db.query<{studio_snapshot:unknown}>('select studio_snapshot from order_items')).rows[0].studio_snapshot,snapshot);
        const dressId=crypto.randomUUID(),dress=createStudioDocument('Dress');dress.dressStyle='shirt-dress';dress.mode='B';
        const saveDress=(rev:number,status:string,document=dress)=>db.query('select studio_save($1,$2,$3::jsonb,$4,$5)',[dressId,rev,JSON.stringify(document),adminAtlas,status]);
        await login(admin,'aal2');
        await assert.rejects(saveDress(0,'draft',{...dress,sex:'male'}),/incompatible fit/);
        await assert.rejects(saveDress(0,'draft',{...dress,dressStyle:'invented'}),/Invalid dress style/);
        await saveDress(0,'draft');
        dress.confirmedBlankPanels=['front','back','collar'];
        await assert.rejects(saveDress(1,'submitted'),/missing panel/);
        dress.confirmedBlankPanels=['front','back','collar','leftSleeve','rightSleeve','leftCuff','rightCuff','waistband'];
        await saveDress(1,'submitted');await saveDress(2,'approved');
        await assert.rejects(db.query('select studio_variant_atlases($1,3,$2::jsonb)',[dressId,JSON.stringify(outputs)]),/6 fitted/);
        const femaleOutputs=Object.fromEntries(Object.entries(outputs).filter(([key])=>key.startsWith('female_')));
        const bad={...femaleOutputs,male_M:femaleOutputs.female_M};delete (bad as Record<string,string>).female_M;
        await assert.rejects(db.query('select studio_variant_atlases($1,3,$2::jsonb)',[dressId,JSON.stringify(bad)]),/Invalid fitted/);
        await login(customer,'aal2');
        await assert.rejects(db.query('select studio_variant_atlases($1,3,$2::jsonb)',[dressId,JSON.stringify(femaleOutputs)]),/MFA/);
        await login(admin,'aal2');
        await db.query('select studio_variant_atlases($1,3,$2::jsonb)',[dressId,JSON.stringify(femaleOutputs)]);
        const dressDesign=(await db.query<{id:string}>('select studio_publish($1,3,700,$2,$3) as id',[dressId,'Cotton','Female shirt dress reviewed and approved'])).rows[0].id;
        await db.exec('reset role');
        const itemId=crypto.randomUUID();await db.query('insert into order_items(id,order_id,design_id) values($1,$2,$3)',[itemId,order,dressDesign]);
        const pinned=(await db.query<{studio_snapshot:{dressStyle:string;variantAtlases:Record<string,string>}}>('select studio_snapshot from order_items where id=$1',[itemId])).rows[0].studio_snapshot;
        assert.equal(pinned.dressStyle,'shirt-dress');assert.equal(Object.keys(pinned.variantAtlases).length,6);
        await db.query('update designs set studio_snapshot=$1 where id=$2',[JSON.stringify({dressStyle:'sheath'}),dressDesign]);
        assert.deepEqual((await db.query<{studio_snapshot:unknown}>('select studio_snapshot from order_items where id=$1',[itemId])).rows[0].studio_snapshot,pinned);
    }
    finally {
        await db.close();
    }
});
