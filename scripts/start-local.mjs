import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { checkLocalPort, migrateLocalDatabase } from './local-db.mjs';

export function localDemoEnvironment(environment) {
  const env={...environment,NODE_ENV:'development',NEXT_PUBLIC_DEMO_MODE:'true',NEXT_PUBLIC_ENABLE_DEMO_PAYMENTS:'false',NEXT_PUBLIC_APP_URL:'http://127.0.0.1:3000'};
  // Empty values remain explicit in the child environment, preventing .env.local
  // from supplying hosted credentials to this isolated demo process.
  for(const key of ['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','LOCAL_DATABASE_URL','CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','GEMINI_API_KEY','NEXT_PUBLIC_GEMINI_API_KEY']) env[key]='';
  if(environment.LOCAL_ENABLE_CLOUDFLARE_AI==='true'){
    for(const key of ['CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN','CLOUDFLARE_AI_MODEL'])if(environment[key])env[key]=environment[key];
  }
  return env;
}

export async function isRunningLocalDemo(fetcher = fetch) {
  try {
    const response=await fetcher('http://127.0.0.1:3000/designs/studio',{redirect:'manual',signal:AbortSignal.timeout(5000)});
    if(response.status!==200)return false;
    const connect=response.headers.get('content-security-policy')?.match(/(?:^|;)\s*connect-src\s+([^;]+)/)?.[1]?.trim().split(/\s+/);
    if(!connect?.includes("'self'")||connect.some(value=>!["'self'",'blob:'].includes(value)))return false;
    const html=await response.text();
    return html.includes('Quijada Tailors')&&(html.includes('demo-owner')||html.includes('demo-customer'));
  } catch {return false;}
}

async function start() {
  if(process.env.VERCEL) throw new Error('This launcher is for local Windows testing, not deployment.');
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  try {await checkLocalPort();}
  catch(error) {
    if(await isRunningLocalDemo()) {
      console.log('Quijada local demo is already running. Reusing the existing server.');
      console.log('Open http://127.0.0.1:3000/designs/studio');
      return;
    }
    throw error;
  }
  const {loadEnvConfig}=createRequire(import.meta.url)('@next/env');
  loadEnvConfig(root,true,{info(){},error(){}});
  migrateLocalDatabase();
  console.log('\nStarting http://127.0.0.1:3000/designs/studio');
  console.log('No sign-in: the app uses browser demo data. PostgreSQL is available separately for SQL tests.');
  console.log(`Hosted Supabase and payments remain disabled. Cloudflare AI is ${process.env.LOCAL_ENABLE_CLOUDFLARE_AI==='true'?'enabled for this loopback server':'disabled (set LOCAL_ENABLE_CLOUDFLARE_AI=true to enable)'}. Press Ctrl+C to stop.\n`);
  const child=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3000'],{cwd:root,env:localDemoEnvironment(process.env),stdio:'inherit',windowsHide:true});
  child.on('error',error=>{console.error(error.message);process.exitCode=1;});
  child.on('exit',code=>{process.exitCode=code ?? 1;});
  process.on('SIGINT',()=>child.kill('SIGINT'));
  process.on('SIGTERM',()=>child.kill('SIGTERM'));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))start().catch(error=>{console.error(error.message);process.exitCode=1;});
