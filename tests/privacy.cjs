const {PGlite}=require('@electric-sql/pglite')
const fs=require('node:fs'),assert=require('node:assert/strict')
const sql=file=>fs.readFileSync('supabase/'+file+'.sql','utf8')
;(async()=>{
 const db=new PGlite()
 const one=async(s,params=[])=>(await db.query(s,params)).rows[0].v
 await db.exec(`
 create role anon;create role authenticated;
 create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;
 create table auth.users(id uuid primary key,is_anonymous boolean,created_at timestamptz,last_sign_in_at timestamptz);
 create table auth.sessions(user_id uuid references auth.users on delete cascade,ip inet);
 create schema cron;
 create table cron.job(jobid int,jobname text,username name);
 create table cron.job_run_details(jobid int,end_time timestamptz);
 alter table cron.job add active boolean default true, add command text default 'select biisi.cleanup();';
 alter table cron.job_run_details add status text default 'succeeded', add command text default 'select biisi.cleanup();';
 create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;
 insert into cron.job values(1,'biisipeli-cleanup',current_user),(2,'other',current_user);
 insert into cron.job_run_details values(1,now()-interval '25h'),(1,now()),(2,now()-interval '25h');
 `+sql('setup').split('-- Supabase:')[0]+'commit;'+sql('upgrade-v2'))
 const ids=Array.from({length:6},()=>crypto.randomUUID())
 for(const [i,id] of ids.entries()){
  await db.query("insert into auth.users values($1,$2,now()-interval '2 hours',case when $3 then now() end)",[id,i!==1,i===2])
  await db.query("insert into auth.sessions values($1,'127.0.0.1')",[id])
 }
 async function call(i,op,args={}){
  await db.query("select set_config('app.uid',$1,false)",[ids[i]])
  await db.exec('set role authenticated')
  try{return await one('select public.biisipeli($1,$2) v',[op,JSON.stringify(args)])}
  finally{await db.exec('reset role')}
 }
 const create=i=>call(i,'create',{settings:{rounds:1,max:20,mode:'each',bonus:true,approve:true,listen:30,pick:60,guess:20,duplicates:false},name:'A',deck:['Testi']})
 const a=await create(3)
 await call(4,'join',{code:a.code,name:'B'})
 const b=await create(5)
 await call(3,'join',{code:b.code,name:'C'})
 await db.query("update biisi.limits set start_at=now()-interval '61m' where uid=$1",[ids[3]])
 await db.exec(sql('privacy'))
 await db.exec(sql('privacy'))
 const count=table=>one('select count(*)::int v from '+table)
 assert.equal(await count('auth.users'),5)
 assert.equal(await count('auth.sessions'),5)
 assert.equal(await count('cron.job_run_details'),2)
 assert.equal(await count("biisi.limits where start_at<now()-interval '1h'"),0)
 assert((await create(0)).deleted)
 await db.exec('set role authenticated')
 await assert.rejects(db.exec('select biisi.cleanup()'),/permission denied/)
 await db.exec('reset role')
 const close=r=>call(3,'close',{room:r.room,seq:r.seq})
 assert((await close(await call(3,'state',{room:a.room}))).expired)
 assert.equal(await count('public.biisi_updates'),1)
 const clean=()=>one('select biisi.cleanup() v')
 await clean()
 assert.equal(await count('auth.users'),5)
 const age=()=>db.exec("update biisi.limits set start_at=now()-interval '16 minutes' where act='closed'")
 await age()
 await clean()
 assert.equal(await count('auth.users'),4)
 assert((await call(4,'state')).deleted)
 assert.equal((await call(3,'state',{room:b.room})).phase,'pending')
 await db.exec("update biisi.rooms set touched=now()-interval '121 minutes'")
 await clean()
 assert.equal(await count('biisi.members'),0)
 await age()
 await clean()
 assert.equal(await count('auth.users'),2)
 assert.equal(await count('auth.sessions'),2)
 assert.equal(await count('biisi.limits'),0)
 assert.equal(await count('auth.users where not is_anonymous'),1)
 const status=(await db.query(sql('privacy-status'))).rows[0]
 assert.equal(status.ajastus_kaytossa,true)
 assert.equal(status.viimeisin_tila,'succeeded')
 assert.equal(Number(status.poistoa_odottavia),0)
 console.log('Privacy SQL OK')
 await db.close()
})().catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1})
