'use strict';
function mix(items){
 const a=items.slice()
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function norm(s){return s.trim().toLocaleLowerCase('fi').replace(/\s+/g,' ')}
function score(round,bonus){
 const {songs,votes}=round
 const count=songs.map((song,k)=>votes.filter((row,p)=>song.p!==p && row[k]===song.p).length)
 return votes.map((row,p)=>{
  const hit=songs.map((s,k)=>s.p!==p && row[k]===s.p)
  const right=hit.filter(Boolean).length
  const known=count[songs.findIndex(s=>s.p===p)]
  const solo=hit.filter((v,k)=>v&&count[k]===1).length
  const perfect=Number(right===songs.length-1)
  return {right,known,solo,perfect,points:right+(bonus?2*perfect+Number(!known)+solo:0)}
 })
}
function stats(g){
 const totals=g.players.map((_,p)=>({p,points:0,right:0,known:0,solo:0,perfect:0,wrong:0}))
 const pair=g.players.map(()=>g.players.map(()=>0))
 for(const r of g.history){
  score(r,g.bonus).forEach((v,i)=>{
   for(const k in v)totals[i][k]+=v[k]
   r.songs.forEach(({p},k)=>{
    const guess=r.votes[i][k]
    if(i===p)return
    if(guess===p)pair[i][p]++
    else totals[guess].wrong++
   })
  })
 }
 return {totals:totals.sort((a,b)=>b.points-a.points),pair}
}
if(typeof module!=='undefined')module.exports={score,stats,mix,norm}
