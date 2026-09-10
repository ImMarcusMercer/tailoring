import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");

test("production-facing defaults do not bypass authentication or enable demo payment", () => {
  const env = read(".env.example");
  assert.match(env, /NEXT_PUBLIC_DEMO_MODE=false/);
  assert.match(env, /NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false/);
  assert.doesNotMatch(env, /SUPABASE_(?:SECRET|SERVICE_ROLE)_KEY=\S+/);
});

test("security migration enforces RLS, AAL2 and private storage", () => {
  const sql = read("supabase/migrations/20260912_v1_2_security_auth.sql");
  assert.match(sql, /create schema if not exists private/i);
  assert.match(sql, /revoke insert, update, delete|revoke update on public\.profiles/i);
  assert.match(sql, /actor_aal <> 'aal2'/i);
  assert.match(sql, /\('design-assets','design-assets',false/i);
  assert.match(sql, /\('custom-artwork','custom-artwork',false/i);
  assert.match(sql, /\('garment-models','garment-models',false/i);
  assert.match(sql, /storage\.foldername\(name\).*auth\.uid\(\)/is);
  assert.match(sql, /demo_payments_enabled boolean not null default false/i);
});

test("elevated Supabase key remains server-only", () => {
  const admin = read("lib/supabase/admin.ts");
  assert.match(admin, /import "server-only"/);
  assert.match(admin, /SUPABASE_SECRET_KEY/);
  assert.doesNotMatch(admin, /NEXT_PUBLIC_SUPABASE_(?:SECRET|SERVICE_ROLE)/);
});

test("auth redirects use a shared same-origin sanitizer", () => {
  const helper = read("lib/safe-redirect.ts");
  assert.match(helper, /value\.startsWith\("\/\/"\)/);
  assert.match(helper, /value\.includes\("\\\\"\)/);
  for (const path of ["app/auth/page.tsx", "app/auth/mfa/page.tsx", "app/auth/callback/route.ts"]) {
    assert.match(read(path), /safeNextPath/);
  }
});

test("UI source contains no decorative CSS gradients", () => {
  const css = read("app/globals.css");
  assert.doesNotMatch(css, /(?:linear|radial|conic)-gradient\s*\(/i);
});
