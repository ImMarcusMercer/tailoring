import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

async function database(freshInstall: boolean) {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);
    create function storage.foldername(name text) returns text[] language sql immutable as $$select string_to_array(name,'/')$$;
    grant usage on schema public,auth,storage to authenticated,anon;
    alter default privileges in schema public grant all on tables to authenticated;
    alter default privileges in schema public grant usage,select on sequences to authenticated;
  `);
  const scripts = freshInstall ? ["supabase/setup_v1.3.sql"] : [
    "supabase/schema.sql",
    ...["20260910_profile_permissions", "20260911_full_functionality", "20260912_v1_2_security_auth", "20260913_v1_3_role_design_controls", "20261129_bulk_jersey_details", "20261201_checkout_validation", "20261202_custom_design_requests"].map(name => `supabase/migrations/${name}.sql`),
  ];
  for (const script of scripts) {
    const sql = (await readFile(script, "utf8")).replace('create extension if not exists "pgcrypto";', "");
    await db.exec(sql);
  }
  return db;
}

for (const freshInstall of [false, true]) {
  test(`${freshInstall ? "fresh installer" : "migration upgrade"}: checkout requires and retains every jersey's details`, async () => {
    const db = await database(freshInstall);
    try {
      // Reapplying the validation patch must be harmless.
      await db.exec(await readFile("supabase/migrations/20261201_checkout_validation.sql", "utf8"));
      const customer = crypto.randomUUID(), design = crypto.randomUUID();
      await db.query("insert into auth.users(id,email) values($1,$2)", [customer, "checkout@test.local"]);
      await db.query(`insert into public.designs(id,name,category,description,base_price,fabric,is_published,available_sizes)
        values($1,'Jersey','Jersey','Checkout testing jersey',100,'Cotton',true,array['M','L'])`, [design]);
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [customer]);
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: customer, aal: "aal1" })]);
      await db.exec("set role authenticated");
      const run = (command: object) => db.query("select public.atelier_mutate($1::jsonb)", [JSON.stringify(command)]);
      const detail = { size: "M", surname: "Santos", jersey_number: "7", sex: "female" };
      const create = {
        type: "order.create", customer_id: "", customerName: "Checkout Customer", phone: "09123456789",
        design_id: design, size: "M", measurement_profile_id: null, due_date: "2099-12-31",
        notes: "", custom: null, method: "shop", simulate: false,
      };
      for (const quantity of [1, 2, 3]) {
        for (const jersey_details of [undefined, null, {}, "invalid", [], [detail, detail, detail, detail]]) {
          await assert.rejects(run({ ...create, id: crypto.randomUUID(), quantity, jersey_details }), /Enter details for every jersey/);
        }
        for (const invalid of [{ surname: " " }, { jersey_number: "100" }, { sex: "" }, { size: "XL" }]) {
          await assert.rejects(run({ ...create, id: crypto.randomUUID(), quantity, jersey_details: Array.from({ length: quantity }, () => ({ ...detail, ...invalid })) }), /valid size|sizes are unavailable/);
        }
        const id = crypto.randomUUID();
        const jersey_details = Array.from({ length: quantity }, (_, index) => ({ ...detail, size: index % 2 ? "L" : "M", surname: `Santos ${index + 1}`, jersey_number: String(index + 7) }));
        await run({ ...create, id, quantity, jersey_details });
        const saved = (await db.query<{ jersey_details: unknown }>("select jersey_details from public.order_items where order_id=$1", [id])).rows[0];
        assert.deepEqual(saved.jersey_details, jersey_details);
      }
      assert.equal((await db.query("select id from public.orders")).rows.length, 3);
      assert.equal((await db.query("select id from public.customers")).rows.length, 1);

      // Exercise production against the final database definition, not just
      // the earlier schema covered by the operational database suite.
      const orderId = (await db.query<{ id: string }>("select id from public.orders where total=100")).rows[0].id;
      await db.exec("reset role");
      const owner = crypto.randomUUID();
      await db.query("insert into auth.users(id,email) values($1,$2)", [owner, "owner@test.local"]);
      await db.query("update public.profiles set role='owner' where id=$1", [owner]);
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner]);
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub: owner, aal: "aal2" })]);
      await db.exec("set role authenticated");
      await assert.rejects(run({ type: "order.status", id: orderId, status: "payment_received", notes: "" }), /payment/i);
      await run({ type: "payment.record", id: crypto.randomUUID(), order_id: orderId, amount: 100, method: "shop", status: "paid", reference: "AUDIT-RECEIPT", provider: "manual" });
      for (const status of ["payment_received", "measurements_confirmed", "cutting", "sewing", "fitting", "finishing", "ready", "completed"]) {
        await run({ type: "order.status", id: orderId, status, notes: "Audit workflow" });
      }
      assert.equal((await db.query<{ status: string }>("select status from public.orders where id=$1", [orderId])).rows[0].status, "completed");
      assert.equal((await db.query("select id from public.order_status_history where order_id=$1", [orderId])).rows.length, 9);
      await assert.rejects(run({ type: "order.status", id: orderId, status: "cancelled", notes: "" }), /Closed orders/);
    } finally { await db.close(); }
  });
}
