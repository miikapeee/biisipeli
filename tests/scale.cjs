const assert=require('node:assert/strict')
require('./db.cjs')().then(async send=>{
 for (const n of [5,10,20]){
 const ids=Array.from({length:n},()=>crypto.randomUUID())
 let r
 const act=(i,op,args={})=>send(ids[i],op,{room:r?.room,seq:r?.seq,...args})
 r=await act(0,'create',{settings:{rounds:2,max:n,mode:'all',bonus:false,approve:false,listen:30,pick:60,guess:20,duplicates:false},name:'A',deck:['Testi','Testi 2','Testi 3']})
 const pids=[r.me]
 for(let i=1;i<n;i++){r=await act(i,'join',{code:r.code,name:'B'+i});pids.push(r.me)}
 await act(0,'transfer',{pid:pids[1]})
 await assert.rejects(act(0,'draw'))
 for(let round=1;round<=2;round++){
 r=await act(1,'draw')
 assert.equal(r.round,round)
 r=await act(1,'pick')
 for(let i=0;i<n;i++)await act(i,'song',{title:'song'+i,artist:'test'})
 r=await act(1,'listen')
 for(let i=0;i<n;i++)r=await act(1,'heard')
 console.log(r.people.map(p=>p.name).join(','))
 const votes=Object.fromEntries(r.tracks.map(t=>[t.ord,pids[+t.title.slice(4)]]))
 await Promise.all(ids.map((_,i)=>act(i,'vote',{votes})))
 await assert.rejects(act(1,'vote',{votes}))
 r=await act(1,'show')
 for(let i=0;i<n;i++)r=await act(1,'next')
 assert.equal(r.phase,'board')
 }
 r=await act(1,'end')
 assert(r.people.every(p=>p.points===2*(n-1)))
 await act(1,'close')
 assert((await act(0,'state')).expired)
 console.log(n,'players, two rounds, handover, locked votes, cleanup OK')
 }
}).catch(e=>{console.error(e.message,e.where);process.exitCode=1})
