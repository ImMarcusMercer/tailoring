import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalDatabaseUrl, transactionBody, migrationHashes } from '../scripts/local-db.mjs';
import { localDemoEnvironment, isRunningLocalDemo } from '../scripts/start-local.mjs';

test('local migration target rejects remote URLs, placeholders and connection-host overrides',()=>{
  for(const url of ['postgresql://postgres:secret@db.example.com/test','https://localhost/test','postgresql://postgres:secret@127.0.0.1/DATABASE_NAME','postgresql://postgres:secret@localhost/test?host=remote.example.com','postgresql://postgres:secret%00@localhost/test','invalid']) assert.throws(()=>parseLocalDatabaseUrl(url));
  const target=parseLocalDatabaseUrl('postgresql://postgres:p%40ss@localhost:5432/test');assert.equal(target.host,'127.0.0.1');assert.equal(target.password,'p@ss');assert.equal(target.database,'test');
});
test('atomic migration wrapper preserves PL/pgSQL bodies while removing outer transaction statements',()=>{
  const sql='begin;\ncreate function example() returns void language plpgsql as $$\nbegin\n perform 1;\nend $$;\ncommit;';
  const body=transactionBody(sql);assert.ok(body.includes('$$\nbegin\n perform 1;\nend $$;'));assert.ok(!body.startsWith('begin;'));assert.ok(!body.endsWith('commit;'));
});
test('Git line-ending conversion does not look like a changed migration; SQL edits still do',()=>{
  assert.equal(migrationHashes('select 1;\r\n').sha256,migrationHashes('select 1;\n').sha256);
  assert.notEqual(migrationHashes('select 1;\n').sha256,migrationHashes('select 2;\n').sha256);
});
test('local launcher enables only demo mode and isolates hosted credentials without changing its input',()=>{
  const original={PATH:'existing-path',NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'test-only-placeholder',NEXT_PUBLIC_DEMO_MODE:'false',LOCAL_DATABASE_URL:'test-only-placeholder'};
  const local=localDemoEnvironment(original);assert.equal(local.NEXT_PUBLIC_DEMO_MODE,'true');assert.equal(local.NEXT_PUBLIC_SUPABASE_URL,'');assert.equal(local.SUPABASE_SECRET_KEY,'');assert.equal(local.LOCAL_DATABASE_URL,'');assert.equal(local.PATH,'existing-path');assert.equal(original.NEXT_PUBLIC_DEMO_MODE,'false');
});

test('local Cloudflare opt-in preserves only the configured Cloudflare credentials',()=>{
  const original={LOCAL_ENABLE_CLOUDFLARE_AI:'true',CLOUDFLARE_ACCOUNT_ID:'test-account',CLOUDFLARE_API_TOKEN:'test-token',CLOUDFLARE_AI_MODEL:'test-model',NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',SUPABASE_SECRET_KEY:'test-secret',GEMINI_API_KEY:'test-other-provider'};
  const enabled=localDemoEnvironment(original);
  assert.equal(enabled.CLOUDFLARE_API_TOKEN,'test-token');assert.equal(enabled.CLOUDFLARE_ACCOUNT_ID,'test-account');assert.equal(enabled.CLOUDFLARE_AI_MODEL,'test-model');
  assert.equal(enabled.NEXT_PUBLIC_SUPABASE_URL,'');assert.equal(enabled.SUPABASE_SECRET_KEY,'');assert.equal(enabled.GEMINI_API_KEY,'');assert.equal(enabled.NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS,'false');
  assert.equal(localDemoEnvironment({...original,LOCAL_ENABLE_CLOUDFLARE_AI:'false'}).CLOUDFLARE_API_TOKEN,'');
});
test('a running isolated Salapang demo is reused, while other apps and hosted-connected servers are rejected',async()=>{
  const response=(body='Salapang Tailors demo-owner',csp="connect-src 'self' blob:",status=200)=>async()=>new Response(body,{status,headers:{'Content-Security-Policy':csp}});
  assert.equal(await isRunningLocalDemo(response()),true);
  assert.equal(await isRunningLocalDemo(response('Another application')),false);
  assert.equal(await isRunningLocalDemo(response(undefined,"connect-src 'self' https://example.supabase.co")),false);
  assert.equal(await isRunningLocalDemo(response(undefined,undefined,302)),false);
  assert.equal(await isRunningLocalDemo(async()=>{throw new Error('Offline');}),false);
});
