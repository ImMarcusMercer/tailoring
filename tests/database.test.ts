import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

test("Supabase migration: transactional operations, balances, RLS and role permissions", async () => {
  const db = new PGlite();
  try {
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
    `);
    const schema = (await readFile("supabase/schema.sql", "utf8")).replace(
      'create extension if not exists "pgcrypto";',
      "",
    );
    await db.exec(schema);
    // Supabase supplies these default API grants. The migration revokes mutations.
    await db.exec(
      "grant all on all tables in schema public to authenticated; grant usage,select on all sequences in schema public to authenticated;",
    );
    await db.exec(
      await readFile(
        "supabase/migrations/20260910_profile_permissions.sql",
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        "supabase/migrations/20260911_full_functionality.sql",
        "utf8",
      ),
    );
    for (const migration of [
      "20260912_v1_2_security_auth.sql",
      "20260913_v1_3_role_design_controls.sql",
    ]) {
      await db.exec(await readFile(`supabase/migrations/${migration}`, "utf8"));
    }
    const owner = crypto.randomUUID(),
      customer = crypto.randomUUID(),
      other = crypto.randomUUID();
    for (const id of [owner, customer, other])
      await db.query("insert into auth.users(id,email) values($1,$2)", [
        id,
        `${id}@test.local`,
      ]);
    await db.query("update public.profiles set role='owner' where id=$1", [
      owner,
    ]);
    const as = async (id: string, aal = "aal2") => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ sub: id, aal }),
      ]);
      await db.exec("set role authenticated");
    };
    const run = async (command: object) =>
      db.query("select public.atelier_mutate($1::jsonb)", [
        JSON.stringify(command),
      ]);
    await as(owner, "aal1");
    await assert.rejects(run({ type: "design.save", data: { id: crypto.randomUUID() } }), /Two-factor/);
    await assert.rejects(run({ type: "profile.role", id: other, role: "staff" }), /Two-factor/);
    await as(customer);
    await db.query("update public.profiles set display_name=$1, phone=$2 where id=$3", ["Updated Customer", "09123456789", customer]);
    assert.equal((await db.query<{ display_name: string }>("select display_name from public.profiles where id=$1", [customer])).rows[0].display_name, "Updated Customer");
    await as(owner);
    const did = crypto.randomUUID();
    await run({
      type: "design.save",
      data: {
        id: did,
        name: "Test shirt",
        category: "Shirt",
        description: "A testing garment",
        base_price: 100,
        fabric: "Cotton",
        front_asset_path: "front.png",
        back_asset_path: "back.png",
        model_asset_path: null,
        is_published: true,
        available_sizes: ["M", "XL"],
      },
    });
    await as(customer);
    const oid = crypto.randomUUID(),
      create = {
        type: "order.create",
        id: oid,
        customer_id: "",
        customerName: "Test Customer",
        phone: "09123456789",
        design_id: did,
        size: "XL",
        quantity: 2,
        measurement_profile_id: null,
        due_date: "2099-12-31",
        notes: "Test order",
        custom: null,
        method: "shop",
        simulate: false,
      };
    await run(create);
    await run(create);
    const customOrder = (actor: string) => ({ ...create, id: crypto.randomUUID(), design_id: null, custom: {
      name: "Custom shirt", category: "Shirt", fabric: "Cotton", notes: "Custom request",
      front: `asset://custom-artwork/${actor}/front.png`, back: `asset://custom-artwork/${actor}/back.png`,
    } });
    await assert.rejects(run(customOrder(customer)), /administrators only/);
    await assert.rejects(run({ ...create, id: crypto.randomUUID(), method: "ewallet", simulate: true }), /Demo payments are disabled/);
    await as(owner, "aal1");
    await assert.rejects(run(customOrder(owner)), /Two-factor/);
    await as(customer);
    const orders = await db.query<{ total: string }>(
      "select total from public.orders",
    );
    assert.equal(orders.rows.length, 1);
    assert.equal(Number(orders.rows[0].total), 200);
    await assert.rejects(
      run({
        type: "order.status",
        id: oid,
        status: "payment_received",
        notes: "",
      }),
      /Staff/,
    );
    await assert.rejects(
      db.query("update public.profiles set role='owner' where id=$1", [
        customer,
      ]),
      /permission denied/,
    );
    await assert.rejects(
      db.query("update public.orders set subtotal=0 where id=$1", [oid]),
      /permission denied/,
    );
    await as(other);
    assert.equal(
      (await db.query("select * from public.orders")).rows.length,
      0,
    );
    await assert.rejects(run(create), /another customer/);
    await as(owner);
    const payment = {
      type: "payment.record",
      id: crypto.randomUUID(),
      order_id: oid,
      amount: 200,
      method: "shop",
      reference: "RECEIPT",
      status: "paid",
      provider: "manual",
    };
    await run(payment);
    await run(payment);
    assert.equal(
      (await db.query("select * from public.payments")).rows.length,
      1,
    );
    await assert.rejects(
      run({ ...payment, id: crypto.randomUUID(), amount: 1, reference:'UNIQUE-OVERPAY-RECEIPT' }),
      /exceeds/,
    );
    await assert.rejects(
      run({
        ...payment,
        id: crypto.randomUUID(),
        amount: 201,
        status: "refunded",
      }),
      /exceeds/,
    );
    await run({
      type: "order.status",
      id: oid,
      status: "payment_received",
      notes: "Receipt verified",
    });
    const item = crypto.randomUUID();
    await run({
      type: "inventory.save",
      data: {
        id: item,
        sku: "TEST-FAB",
        name: "Test fabric",
        category: "Fabric",
        unit: "m",
        reorder_level: 2,
        default_cost: 10,
        supplier_id: null,
        is_active: true,
      },
    });
    const stock = {
      type: "stock.record",
      id: crypto.randomUUID(),
      inventory_item_id: item,
      order_id: null,
      transaction_type: "purchase",
      quantity: 10,
      unit_cost: 10,
      notes: "Received",
    };
    await run(stock);
    await run({
      ...stock,
      id: crypto.randomUUID(),
      order_id: oid,
      transaction_type: "reserve",
      quantity: 3,
    });
    await assert.rejects(
      run({
        ...stock,
        id: crypto.randomUUID(),
        order_id: oid,
        transaction_type: "consume",
        quantity: 4,
      }),
      /Insufficient/,
    );
    await run({
      ...stock,
      id: crypto.randomUUID(),
      order_id: oid,
      transaction_type: "consume",
      quantity: 1,
    });
    await run({
      type: "order.status",
      id: oid,
      status: "cancelled",
      notes: "Customer cancellation",
    });
    const b = await db.query<{ on_hand: string; reserved: string }>(
      "select on_hand,reserved from public.inventory_balances where id=$1",
      [item],
    );
    assert.equal(Number(b.rows[0].on_hand), 9);
    assert.equal(Number(b.rows[0].reserved), 0);
    assert.equal(
      (
        await db.query(
          "select * from public.order_status_history where order_id=$1",
          [oid],
        )
      ).rows.length,
      3,
    );
    // A failure after creating the customer must roll back every earlier write.
    const before = (await db.query("select * from public.customers")).rows
      .length;
    await assert.rejects(
      run({
        ...create,
        id: crypto.randomUUID(),
        customerName: "Rollback Customer",
        measurement_profile_id: crypto.randomUUID(),
      }),
      /Measurements/,
    );
    assert.equal(
      (await db.query("select * from public.customers")).rows.length,
      before,
    );
    await as(customer);
    await run({
      type: "review.save",
      id: crypto.randomUUID(),
      design_id: did,
      rating: 5,
      comment: "Good fit",
    });
    await run({
      type: "review.save",
      id: crypto.randomUUID(),
      design_id: did,
      rating: 4,
      comment: "Updated review",
    });
    assert.equal(
      (await db.query("select * from public.design_reviews")).rows.length,
      1,
    );
    assert.equal(
      (await db.query("select * from public.inventory_balances")).rows.length,
      0,
    );
    await as(owner);
    const supplier=crypto.randomUUID(), standalone=crypto.randomUUID(), measurement=crypto.randomUUID();
    await run({type:"supplier.save",data:{id:supplier,name:"Supplier",contact_person:"Contact",phone:"09123456789",email:"",lead_time_days:3,notes:""}});
    await run({type:"customer.save",data:{id:standalone,full_name:"Standalone Customer",phone:"09123456789",email:"",address:"",auth_user_id:null}});
    await run({type:"measurement.save",data:{id:measurement,customer_id:standalone,name:"Shirt fit",garment_type:"Shirt",measurements:{chest:38,waist:32,shoulder:17,sleeve:24,length:29},notes:""}});
    await assert.rejects(run({type:"delete",table:"customers",id:standalone}),/measurements/);
    await run({type:"delete",table:"measurement_profiles",id:measurement});
    await run({type:"delete",table:"customers",id:standalone});
    await run({type:"delete",table:"suppliers",id:supplier});
    const another=crypto.randomUUID();await run({...create,id:another});
    await run({type:"order.update",id:another,due_date:"2099-11-20",notes:"Assigned",assigned_to:owner});
    const fitting=crypto.randomUUID(), fittingData={id:fitting,order_id:another,scheduled_at:"2099-11-10T01:00:00Z",status:"scheduled",notes:"First fitting",adjustment_notes:""};
    await run({type:"fitting.save",data:fittingData});
    await assert.rejects(run({type:"fitting.save",data:{...fittingData,id:crypto.randomUUID()}}),/unique constraint/);
    await run({type:"fitting.save",data:{...fittingData,status:"completed",adjustment_notes:"Shorten sleeve"}});
    await run({type:"profile.role",id:other,role:"staff"});
    await as(other);
    await assert.rejects(run({type:"profile.role",id:customer,role:"owner"}),/Only an owner/);
    await assert.rejects(run({type:"supplier.save",data:{id:crypto.randomUUID(),name:"Disallowed",lead_time_days:1}}),/Administrator/);
  } finally {
    await db.close();
  }
});
