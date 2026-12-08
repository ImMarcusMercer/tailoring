import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");

function allUiSource() {
  const roots = ["app", "components"];
  const files = [];
  const walk = (path) => {
    for (const entry of fs.readdirSync(path, { withFileTypes: true })) {
      const target = `${path}/${entry.name}`;
      if (entry.isDirectory()) walk(target);
      else if (/\.(?:ts|tsx|css)$/.test(entry.name)) files.push(target);
    }
  };
  roots.forEach(walk);
  return files.map((path) => read(path)).join("\n");
}

test("production-facing defaults do not bypass authentication or enable demo payment", () => {
  const env = read(".env.example");
  assert.match(env, /NEXT_PUBLIC_DEMO_MODE=false/);
  assert.match(env, /NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS=false/);
  assert.doesNotMatch(env, /SUPABASE_(?:SECRET|SERVICE_ROLE)_KEY=\S+/);
});

test("v1.2 security baseline enforces RLS, AAL2 and private storage", () => {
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

test("v1.3 disables customer custom-design submission at both data and storage layers", () => {
  const sql = read("supabase/migrations/20260913_v1_3_role_design_controls.sql");
  assert.match(sql, /customer_custom_designs_enabled boolean not null default false/i);
  assert.match(sql, /set customer_custom_designs_enabled = false/i);
  assert.match(sql, /create or replace function private\.enforce_custom_design_access\(\)/i);
  assert.match(sql, /actor_role in \('owner','admin'\)/i);
  assert.match(sql, /actor_aal <> 'aal2'/i);
  assert.match(sql, /actor_role = 'customer' and feature_enabled/i);
  assert.match(sql, /create trigger enforce_custom_design_access_trigger/i);
  assert.match(sql, /v1\.3 admin custom artwork insert/i);
  assert.match(sql, /v1\.3 customer custom artwork insert/i);
  assert.match(sql, /customer_custom_designs_enabled/is);
});

test("role map keeps customers out of management and design-admin sections", () => {
  const permissions = read("lib/permissions.ts");
  assert.match(permissions, /designAdmin:\s*\["owner",\s*"admin"\]/);
  assert.match(permissions, /customDesign:\s*\["owner",\s*"admin"\]/);
  for (const section of ["customers", "inventory", "suppliers", "reports"]) {
    const line = permissions.match(new RegExp(`${section}:\\s*\\[[^\\]]+\\]`))?.[0] || "";
    assert.ok(line, `${section} permission must exist`);
    assert.doesNotMatch(line, /"customer"/);
  }
  const audit = permissions.match(/audit:\s*\[[^\]]+\]/)?.[0] || "";
  assert.doesNotMatch(audit, /"customer"|"staff"/);

  const adminPage = read("app/(app)/designs/admin/page.tsx");
  const customRequestPage = read("app/(app)/designs/custom/page.tsx");
  assert.match(adminPage, /requireAdmin\(\{ requireAal2: true \}\)/);
  assert.match(customRequestPage, /requireSection\("designs"\)/);
  assert.match(read("components/CustomDesignRequests.tsx"), /Submit request/);
});

test("customer navigation contains only customer-facing sections", () => {
  const nav = read("components/ShopNavigation.tsx");
  const customerBlock = nav.match(/const customerLinks:[\s\S]*?\];/)?.[0] || "";
  assert.match(customerBlock, /Browse designs/);
  assert.match(customerBlock, /My orders/);
  assert.match(customerBlock, /Profile & security/);
  assert.doesNotMatch(customerBlock, /Customers|Inventory|Suppliers|Reports|Audit logs/);
});

test("account creation requires password confirmation", () => {
  const auth = read("app/auth/page.tsx");
  assert.match(auth, /confirm[_-]?password/i);
  assert.match(auth, /Passwords do not match/i);
});

test("design administration has an explicit create-save-showcase flow", () => {
  const design = read("components/DesignPages.tsx");
  assert.match(design, /Create design/);
  assert.match(design, /Save to database|Save design/i);
  assert.match(design, /Showcase|visible to customers/i);
  assert.match(design, /type:\s*"design\.save"/);
  assert.match(design, /<LiquidDialog[\s\S]*?Create design/is);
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

test("brand is Quijada Tailors and old product name is removed from UI", () => {
  const ui = allUiSource();
  assert.match(ui, /Quijada Tailors/);
  assert.doesNotMatch(ui, /AtelierOS|Salapang Tailors|Salapang Design Studio|Salapang AI help/);
});

test("UI source contains no decorative CSS gradients", () => {
  const css = read("app/globals.css");
  assert.doesNotMatch(css, /(?:linear|radial|conic)-gradient\s*\(/i);
});
