// Isolated local PostgreSQL fixtures; every change is rolled back.
import {openLocalDatabase} from './local-db.mjs';
const db=openLocalDatabase(),design=crypto.randomUUID();
const accounts=Object.fromEntries(['owner','admin','staff','designer','customer'].map(role=>[role,crypto.randomUUID()]));
const quote=value=>`'${String(value).replaceAll("'","''")}'`;
const identity=(id,aal)=>`select set_config('request.jwt.claim.sub',${quote(id)},true),set_config('request.jwt.claims',${quote(JSON.stringify({sub:id,aal}))},true);`;
const command=pose=>`public.atelier_mutate(${quote(JSON.stringify({type:'design.pose',id:design,pose}))}::jsonb)`;
const deny=(expression,message)=>`do $$ begin begin perform ${expression}; raise exception 'TEST: unauthorized action accepted'; exception when others then if position(${quote(message)} in sqlerrm)=0 then raise; end if; end; end $$;`;
let checks='';
for(const role of ['staff','designer','customer'])checks+=identity(accounts[role],'aal2')+deny(command('relaxed'),'Administrator MFA');
checks+=identity(accounts.owner,'aal1')+deny(command('relaxed'),'Administrator MFA');
checks+=identity(accounts.admin,'aal2')+`select ${command('relaxed')};`;
checks+=identity(accounts.owner,'aal2')+`select ${command('staggered')};`+deny(command('invalid'),'Invalid catalog pose');
db.execute(`begin;
 insert into auth.users(id,email) values ${Object.values(accounts).map(id=>`(${quote(id)},${quote(id+'@pose.invalid')})`).join(',')};
 ${Object.entries(accounts).map(([role,id])=>`update public.profiles set role=${quote(role)}::public.user_role where id=${quote(id)};`).join('\n')}
 insert into public.designs(id,name,category,description,base_price,fabric,is_published) values(${quote(design)},'Pose fixture','Jersey','Temporary pose validation',100,'Cotton',true);
 set local role authenticated;
 ${checks}
 do $$ begin
 if (select catalog_pose from public.designs where id=${quote(design)})<>'staggered' then raise exception 'Pose persistence failed'; end if;
 if not exists(select 1 from jsonb_array_elements(public.guest_catalog()->'designs') d where d->>'id'=${quote(design)} and d->>'catalog_pose'='staggered') then raise exception 'Public pose projection failed'; end if;
 end $$;
 rollback;`);
console.log('PASS local PostgreSQL: staff/designer/customer and non-MFA owner denied; MFA admin/owner accepted; invalid pose rejected; saved pose publicly readable. Fixtures rolled back.');
