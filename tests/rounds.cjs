const assert=require('node:assert/strict')
module.exports=async send=>{
 const ids=Array.from({length:3},()=>crypto.randomUUID())
 const settings={rounds:1,max:20,mode:'all',bonus:true,approve:false,listen:30,pick:60,guess:20,duplicates:false,hide:true,edit:true,skip:true,tie:true,keep:true,hit:2,miss:1,perfect:2,unknown:1,known:0,solo:1}
 let r
 const act=(i,op,args={})=>send(ids[i],op,{room:r?.room,seq:r?.seq,...args})
 const host=async(op,args)=>{r=await act(0,op,args);assert(!r.error,r.error)}
 await host('create',{settings,name:'A',deck:['a','b','c','d']})
 const names=[r.me]
 for(let i=1;i<3;i++)names.push((await act(i,'join',{code:r.code,name:'B'+i})).me)
 const pick=async()=>{
  await host('pick')
  await act(0,'song',{title:'before',artist:'test'})
  for(let i=0;i<3;i++)await act(i,'song',{title:'song'+i,artist:'test'})
  await host('state')
  assert(r.ready)
  await assert.rejects(act(0,'song',{title:'after',artist:'test'}))
  await host('listen')
  assert.equal(r.deadline,null)
  await host('timer')
  await host('pause');await host('pause')
  assert(r.deadline)
 }
 await host('draw');const first=r.topic
 await pick()
 const omitted=r.title
 await assert.rejects(act(1,'skip'))
 await host('skip');await host('heard');await host('heard')
 assert.equal(r.tracks.length,2)
 assert(!r.tracks.some(t=>t.own||t.title===omitted))
 const votes=Object.fromEntries(r.tracks.map(t=>[t.ord,names[+t.title.at(-1)]]))
 for(let i=0;i<3;i++)await act(i,'vote',{votes})
 await host('show');await host('next');await host('next')
 assert.equal(r.phase,'board')
 assert.deepEqual(r.people.map(p=>p.points).sort(),[4,4,6])
 await host('end')
 assert.equal(r.summary.length,2)
 await host('rematch')
 assert.equal(r.match,2);assert.equal(r.total,3)
 assert(r.people.every(p=>!p.points))
 await host('draw');assert.notEqual(first,r.topic)
 await pick()
 await host('heard');await host('heard');await host('heard')
 for(let i=0;i<3;i++){
  const list=Object.fromEntries(r.tracks.map(t=>[t.ord,names[+t.title.at(-1)]]))
  if(i===2)for(const k in list)list[k]=list[k]===names[0]?names[1]:names[0]
  await act(i,'vote',{votes:list})
 }
 await host('show');for(let i=0;i<3;i++)await host('next')
 const low=r.people.find(p=>p.id===names[2]).points
 await host('tie');assert.equal(r.finalists.length,2)
 await pick()
 await host('heard');await host('heard');await host('heard')
 for(let i=0;i<3;i++)await act(i,'vote',{votes:Object.fromEntries(r.tracks.map(t=>[t.ord,names[+t.title.at(-1)]]))})
 await host('show');for(let i=0;i<3;i++)await host('next')
 assert.equal(r.people.find(p=>p.id===names[2]).points,low)
 await host('end')
 await host('rematch',{settings:{...settings,mode:'each'},deck:['z']})
 await host('draw');await pick()
 await host('skip');await host('skip');await host('skip')
 assert.equal(r.phase,'board');assert(r.people.every(p=>!p.points))
 console.log('v2 passed')
}
