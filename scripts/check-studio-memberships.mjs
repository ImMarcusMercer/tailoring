// LOCAL_DATABASE_URL only. Isolated fixture IDs and cleanup; no hosted writes.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {openLocalDatabase} from './local-db.mjs';
import {createStudioDocument} from '../lib/studio-document.ts';
const db=openLocalDatabase(),customer=crypto.randomUUID(),other=crypto.randomUUID(),designer=crypto.randomUUID(),atlas=crypto.randomUUID();
const initial=Array.from({length:3},()=>crypto.randomUUID()),racing=[crypto.randomUUID(),crypto.randomUUID()];
const quote=v=>`'${String(v).replaceAll("'","''")}'`,json=v=>`${quote(JSON.stringify(v))}::jsonb`;
const identity=(id=customer)=>`select set_config('request.jwt.claim.sub',${quote(id)},true),set_config('request.jwt.claims',${json({sub:id,aal:'aal1'})}::text,true);set local role authenticated;`;
const doc=createStudioDocument();doc.name='Membership fixture';
const save=(id,revision=0)=>`public.studio_save(${quote(id)},${revision},${json(doc)},${quote(atlas)},'draft','')`;
const denied=(sql,message)=>`do $$ begin begin perform ${sql};raise exception 'TEST unexpectedly allowed';exception when others then if position(${quote(message)} in sqlerrm)=0 then raise;end if;end;end $$;`;
const run=sql=>new Promise((resolve,reject)=>{
 const child=spawn(db.psql,['-X','-w','-q','-A','-t','-v','ON_ERROR_STOP=1'],{env:db.env,windowsHide:true,stdio:['pipe','pipe','pipe']});let output='',error='';
 child.stdout.on('data',c=>output+=c);child.stderr.on('data',c=>error+=c);child.on('error',reject);child.on('close',code=>resolve({code,output,error}));child.stdin.end(sql);
});
try{
 db.execute(`begin;insert into auth.users(id,email) values(${quote(customer)},${quote(customer+'@slots.invalid')}),(${quote(other)},${quote(other+'@slots.invalid')}),(${quote(designer)},${quote(designer+'@slots.invalid')});update public.profiles set role='designer' where id=${quote(designer)};
 insert into public.studio_assets(id,owner_id,path,kind,mime,bytes,width,height) values(${quote(atlas)},${quote(customer)},${quote(customer+'/'+atlas+'.png')},'atlas','image/png',1,1,1);
 ${identity()}${initial.map(id=>`select ${save(id)};`).join('\n')}commit;`);
 const race=await Promise.all(racing.map(id=>run(`begin;${identity()}select ${save(id)};commit;`)));
 assert.equal(race.filter(r=>r.code===0).length,1,JSON.stringify(race));
 assert.ok(race.some(r=>r.error.includes('DESIGN_SLOT_LIMIT')));console.log('PASS concurrent customer saves cannot exceed four designs.');
 const extra=Array.from({length:6},()=>crypto.randomUUID()),eleventh=crypto.randomUUID();
 db.execute(`begin;${identity()}
 select ${save(initial[0],1)};
 do $$ declare result jsonb;begin result:=public.studio_activate_demo_membership('ten','monthly');if result->>'plan'<>'ten' or (result->>'limit')::int<>10 then raise exception 'Demo activation not visible';end if;end $$;
 ${extra.map(id=>`select ${save(id)};`).join('\n')}
 ${denied(save(eleventh),'DESIGN_SLOT_LIMIT')}
 select public.studio_reset_demo_membership();
 ${denied(save(eleventh),'DESIGN_SLOT_LIMIT')}
 select ${save(extra[0],1)};
 do $$ begin if (select count(*) from public.studio_drafts where owner_id=${quote(customer)})<>10 then raise exception 'Reset deleted designs';end if;end $$;
 select public.studio_activate_demo_membership('unlimited','yearly');select ${save(eleventh)};
 ${denied("public.studio_activate_demo_membership('lifetime','monthly')",'Invalid demo plan')}
 select public.studio_activate_demo_membership('lifetime','once');
 do $$ declare result jsonb;begin result:=public.studio_membership_state();if result->>'plan'<>'lifetime' or result->>'limit' is not null or result->>'expiresAt' is not null then raise exception 'Lifetime mismatch';end if;end $$;
 rollback;`);console.log('PASS ten-slot cap, unlimited/lifetime activation, reset, existing revision updates, and preserved records.');
 db.execute(`begin;${identity()}select public.studio_activate_demo_membership('ten','monthly');reset role;update public.studio_demo_memberships set started_at=now()-interval '2 months',expires_at=now()-interval '1 month' where user_id=${quote(customer)};${identity()}
 ${denied(save(crypto.randomUUID()),'DESIGN_SLOT_LIMIT')}
 do $$ begin if public.studio_membership_state()->>'plan'<>'free' then raise exception 'Expired plan not free';end if;end $$;
 ${identity(other)}do $$ begin if exists(select 1 from public.studio_demo_memberships where user_id=${quote(customer)}) then raise exception 'Membership privacy failed';end if;end $$;
 ${identity(designer)}${denied("public.studio_activate_demo_membership('ten','monthly')",'Customer account required')}
 rollback;`);console.log('PASS expired entitlements, cross-account RLS, and role boundaries.');
}finally{
 db.execute(`begin;delete from public.studio_revisions where draft_id in(select id from public.studio_drafts where owner_id in(${quote(customer)},${quote(other)},${quote(designer)}));delete from public.studio_drafts where owner_id in(${quote(customer)},${quote(other)},${quote(designer)});delete from public.studio_assets where owner_id=${quote(customer)};delete from public.studio_demo_memberships where user_id in(${quote(customer)},${quote(other)},${quote(designer)});delete from public.audit_logs where actor_id in(${quote(customer)},${quote(other)},${quote(designer)});delete from public.profiles where id in(${quote(customer)},${quote(other)},${quote(designer)});delete from auth.users where id in(${quote(customer)},${quote(other)},${quote(designer)});commit;`);
 console.log('Removed only isolated membership fixtures.');
}
