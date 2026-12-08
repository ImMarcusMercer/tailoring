/** Run unsigned guest checks against an isolated offline production build,
 * then restore the user's normal production build. No hosted writes or AI calls.
 */
import {spawn} from 'node:child_process';
import {openSync,closeSync,mkdirSync} from 'node:fs';
import {checkLocalPort} from './local-db.mjs';
const port=3102;
await checkLocalPort(port);mkdirSync('artifacts',{recursive:true});
const normal={...process.env,NODE_ENV:'production'};
const offline={...normal,NEXT_PUBLIC_DEMO_MODE:'false',NEXT_PUBLIC_SUPABASE_URL:'',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'',NEXT_PUBLIC_SUPABASE_ANON_KEY:'',SUPABASE_SECRET_KEY:'',SUPABASE_SERVICE_ROLE_KEY:'',GEMINI_API_KEY:'',CLOUDFLARE_API_TOKEN:'',CLOUDFLARE_ACCOUNT_ID:''};
async function run(args,env,log){
 const fd=openSync(log,'w');try{return await new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{env,stdio:['ignore',fd,fd],windowsHide:true});child.on('error',reject);child.on('exit',code=>resolve(code??1));});}finally{closeSync(fd);}
}
let server,code=1;
try{
 if(await run(['node_modules/next/dist/bin/next','build'],offline,'artifacts/guest-production-build.log')!==0)throw new Error('Isolated production build failed.');
 const fd=openSync('artifacts/guest-production-server.log','w');
 server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:offline,stdio:['ignore',fd,fd],windowsHide:true});closeSync(fd);
 const deadline=Date.now()+45000;let ready=false;
 while(Date.now()<deadline){
  if(server.exitCode!==null)throw new Error('Production test server exited.');
  try{if((await fetch(`http://127.0.0.1:${port}/designs`)).status===200){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,250));
 }
 if(!ready)throw new Error('Production test server did not become ready.');
 code=await run(['node_modules/@playwright/test/cli.js','test','tests/guest-mode.spec.ts','--workers=1','--reporter=line'],{...offline,PLAYWRIGHT_PORT:String(port),PLAYWRIGHT_REUSE_SERVER:'true',PLAYWRIGHT_CHANNEL:'chrome',PLAYWRIGHT_SOFTWARE_GPU:'true',PLAYWRIGHT_GUEST_PRODUCTION:'true'},'artifacts/guest-production-browser.log');
}catch(error){console.error(error.message);}
finally{
 if(server&&server.exitCode===null){server.kill('SIGTERM');await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,5000);});}
 const restored=await run(['node_modules/next/dist/bin/next','build'],normal,'artifacts/guest-normal-production-build.log');
 if(restored!==0){console.error('Normal production rebuild failed.');code=1;}
}
console.log(`Guest production verification ${code===0?'passed':'failed'}; normal build restored.`);process.exitCode=code;
