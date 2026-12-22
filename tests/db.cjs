const {PGlite}=require('@electric-sql/pglite')
const fs=require('node:fs')
module.exports=async()=>{
 const db=new PGlite()
 const sql=fs.readFileSync('supabase/setup.sql','utf8').split('-- Supabase:')[0]+'commit;'+fs.readFileSync('supabase/upgrade-v2.sql','utf8')
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;"+sql)
 let pending=Promise.resolve()
 return function send(uid,op,args={}){
 const run=async()=>{
 await db.query("select set_config('app.uid',$1,false)",[uid])
 await db.exec("set role authenticated")
 const r=await db.query("select public.biisipeli($1,$2) v",[op,JSON.stringify(args)])
 return r.rows[0].v
 }
 const ret=pending.then(run)
 pending=ret.catch(()=>{})
 return ret
 }
}
if(require.main===module)module.exports().then(async send=>{
 let room
 const ids=Array.from({length:5},()=>crypto.randomUUID())
 const act=async(i,op,args={})=>send(ids[i],op,{room:room?.room,seq:room?.seq,...args})
 const assert=require('node:assert/strict')
 room=await act(0,'create',{settings:{rounds:1,max:20,mode:'each',bonus:true,approve:true,listen:30,pick:60,guess:20,duplicates:false},name:'A',deck:['Testi']})
 for(let i=1;i<4;i++){
 let v=await act(i,'join',{code:room.code,name:'B'+i,role:i===3?'display':'player'})
 assert.deepEqual(Object.keys(v).sort(),['phase','room'])
 room=await act(0,'state')
 room=await act(0,'approve',{pid:room.people.at(-1).id})
 }
 assert((await act(4,'state')).expired)
 await assert.rejects(act(1,'draw'))
 room=await act(0,'draw')
 room=await act(0,'pick')
 for(let i=0;i<3;i++)await act(i,'song',{title:'song'+i,artist:'test'})
 assert(!(JSON.stringify(await act(0,'state')).includes('song1')))
 await assert.rejects(act(3,'song',{title:'song4',artist:'test'}))
 room=await act(0,'listen')
 for(let k=1;k<=3;k++){
 assert(!room.owner)
 room=await act(0,'heard')
 assert(!(await act(3,'state')).tracks)
 for(let i=0;i<3;i++)await act(i,'vote',{votes:{[k]:room.people[+room.title.at(-1)].id}})
 assert(!(await act(0,'state')).votes)
 room=await act(0,'show')
 }
 for(let k=1;k<=3;k++)room=await act(0,'next')
 room=await act(0,'end')
 assert.equal(room.people[0].points,4)
 console.log('SQL ok',room.phase)
 await require('./rounds.cjs')(send)
}).catch(e=>{console.error(e.message,e.where,e.position);process.exitCode=1})

