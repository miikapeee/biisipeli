const signed=n=>n>0?'+'+n:String(n)
const order=()=>active().sort((a,b)=>b.points-a.points)
const leaders=()=>order().filter(p=>p.points===order()[0].points)
const rank=(list,points)=>1+list.filter(n=>n>points).length
const tied=()=>room.settings.tie&&leaders().length>1
const complete=()=>room.finalists||room.settings.rounds>0&&room.round>=room.settings.rounds
function ranking(full){
 const players=order(),s=room.settings
 const old=p=>p.points-(room.last?.[p.id]?.base||0)-(room.last?.[p.id]?.bonus||0)
 return `<div class="ranking">${players.map(p=>{
  const n=rank(players.map(q=>q.points),p.points)
  const d=rank(players.map(old),old(p))-n
  const last=full&&room.last?.[p.id]
  return `<div class="rank ${p.id===room.me?'mine':''}"><b>${n}.</b><div><strong>${person(p)}</strong>${last?`<small>Arvaukset ${signed(last.base)} · Bonukset ${signed(last.bonus)}</small>`:''}</div>${full&&s.showRank&&d?`<span>${d>0?'↑':'↓'}${Math.abs(d)}</span>`:''}<b>${p.points} p</b></div>`
 }).join('')}</div>`
}
function verdict(){
 const r=room,s=r.settings,own=r.me===r.owner,guess=r.votes[r.me]
 const right=Object.values(r.votes).filter(id=>id===r.owner).length
 const award=guess===r.owner,eligible=!r.finalists||r.finalists.includes(r.me)
 const points=!eligible||!guess?0:award?r.finalists?1:s.hit:r.finalists?0:-s.miss
 const personal=own?`Sinun biisisi! ${right===1?'Yksi pelaaja tunnisti sen.':right===0?'Kukaan ei tunnistanut sitä.':right+' pelaajaa tunnisti sen.'}`:
 `${!guess?'Et vastannut':award?'Oikein!':'Väärin'} · ${signed(points)} p${guess?`<small>Arvauksesi · ${nameOf(guess)}</small>`:''}`
 return `<div class="reveal" style="--wait:${s.fun&&s.motion?'1.25s':'0s'}">
 <div class="suspense" aria-hidden="true">${active().slice(0,5).map((p,i)=>`<span style="animation-delay:${i*.12}s">${faces[p.face]||'🎧'}</span>`).join('')}</div>
 <div class="answer">${tag('Biisin valitsi')}<h2>${nameOf(r.owner)}</h2>
 ${r.playing&&s.personal?`<div class="feedback ${award?'win':''}">${personal}</div>`:''}
 ${panel('<h3>Arvaukset</h3>'+active().filter(p=>p.id!==r.owner).map(p=>`<div class="row"><strong>${person(p)}</strong><span>${nameOf(r.votes[p.id])}</span>${r.votes[p.id]===r.owner?'<b class="yes">✓</b>':'<b class="no">×</b>'}</div>`).join(''))}
 </div></div>`
}
function statsView(){
 const r=room,players=active(),songs=r.summary,rows=r.ledger||[]
 if(!songs.length)return '<p>Kaikki biisit ohitettiin.</p>'
 const by=id=>songs.filter(t=>t.owner===id)
 const ratio=(a,b)=>{
  const choices=by(b).filter(t=>t.answers?.[a])
  return choices.length?Math.round(100*choices.filter(t=>t.correct.includes(a)).length/choices.length):null
 }
 const list=arr=>arr.map(person).join(', ')
 function award(label,metric,low=false){
  const values=players.map(p=>metric(p.id)).filter(x=>x!=null)
  if(!values.length)return ''
  const best=low?Math.min(...values):Math.max(...values)
  if(!low&&!best)return ''
  return `<p><strong>${label}</strong><br>${list(players.filter(p=>metric(p.id)===best))}</p>`
 }
 const recognition=id=>{
  const count=by(id).reduce((a,t)=>a+Object.keys(t.answers||{}).length,0)
  return count?by(id).reduce((a,t)=>a+t.correct.length,0)/count:null
 }
 let max=0,pairs=[]
 for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){
  const a=players[i],b=players[j],x=ratio(a.id,b.id),y=ratio(b.id,a.id)
  if(!x||!y)continue
  if(x+y>max){pairs=[];max=x+y}
  if(x+y===max)pairs.push(person(a)+' & '+person(b))
 }
 const climbs=players.map(()=>0),totals=players.map(()=>0)
 for(const line of rows){
  const before=totals.map(n=>rank(totals,n))
  players.forEach((p,i)=>{const a=line[p.id];if(a)totals[i]+=a.base+a.bonus})
  totals.forEach((n,i)=>climbs[i]=Math.max(climbs[i],before[i]-rank(totals,n)))
 }
 const awards=award('Ihmistuntija',id=>songs.filter(t=>t.correct.includes(id)).length)+
 (max?`<p><strong>Sielunkumppanit</strong><br>${pairs.slice(0,5).join('<br>')}${pairs.length>5?' ja '+(pairs.length-5)+' muuta paria':''}</p>`:'')+
 award('Avoin kirja',recognition)+award('Salaperäisin',recognition,true)+
 award('Yksityisetsivä',id=>songs.filter(t=>t.correct.length===1&&t.correct.includes(id)).length)+
 award('Napakymppi',id=>rows.filter(line=>line[id]?.possible&&line[id].possible===line[id].good).length)+
 award('Syntipukki',id=>songs.filter(t=>t.owner!==id).reduce((a,t)=>a+Object.values(t.answers||{}).filter(x=>x===id).length,0))+
 award('Kirikone',id=>climbs[players.findIndex(p=>p.id===id)])
 const stats=players.map(p=>group(person(p)+(p.id===r.me?' · sinä':''),players.filter(q=>p.id!==q.id).map(q=>{
  const value=ratio(p.id,q.id)
  return `<div class="row"><strong>${person(q)}</strong><b>${value===null?'–':value+' %'}</b></div>`
 }).join(''))).join('')
 return (r.settings.stats?group('Kuka tuntee kenet?','<p>Valitse arvaaja. Prosentti kertoo, kuinka usein hän tunnisti kunkin pelaajan biisin vastatessaan.</p>'+stats):'')+
 (r.settings.awards&&awards?group('Erikoispalkinnot',awards):'')
}
function scoreBoard(){
 const final=room.phase==='final'
 let html=final?`<div class="big">🏆</div>${tag(leaders().length>1?'Jaettu voitto':'Voittaja')}<h2>${leaders().map(person).join(', ')}</h2>`:'<h2>Pistetilanne</h2>'
 html+=panel(ranking(!final))
 if(final){
  if(room.host&&room.v===2)html+=primary('askReplay','Uusi peli samalla porukalla')+btn('newRules','Muuta asetuksia ja pelaa uudelleen')
  html+=statsView()+group('Kaikki biisit',room.summary.map(t=>`<p class="list">${esc(t.title)} – ${esc(t.artist)} · ${nameOf(t.owner)}</p>`).join('')+btn('list','Kopioi biisilista'))
 }else if(room.host){
  if(!complete())html+=primary('draw','Seuraava kierros →')
  if(tied()&&(complete()||!room.settings.rounds))html+=`<p>Kärjessä on tasapeli. Ratkaisukierroksella kaikki pelaavat, mutta vain kärjessä olevat voivat saada pisteitä. Oikeasta arvauksesta saa yhden pisteen.</p>`+
  btn('tie','Pelaa ratkaisukierros',complete()?'primary':'secondary')
  html+=btn('end',tied()?'Jaa voitto ja päätä peli':'Näytä lopputulokset',complete()&&!tied()?'primary':'link')
 }else html+='<p>Odotetaan isäntää.</p>'
 return html
}
