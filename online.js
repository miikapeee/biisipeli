'use strict'
const $=s=>document.querySelector(s)
const stage=$('#stage'), modal=$('#modal'), statusEl=$('#status')
const params=new URLSearchParams(location.search)
const screenMode=params.has('display')
const faces=Array.from('🦊🐼🐸🦁🐙🐯🐵🐶🐧🐥🐝🐳🐲🦄🐨🐰🐻🐷🐮🐱')
const connectionKey='kenen-online-v1'
const sup=projectURL&&publishableKey?supabase.createClient(projectURL,publishableKey,{auth:{detectSessionInUrl:false}}):null
let room,channel,watchId,busy=false,resync=false,realtime=false,offset=0,lastPaint='',alertTimer,poll,queued
const esc=t=>String(t??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const btn=(a,t,c='secondary',id='')=>`<button type="button" class="${c}" data-action="${a}" data-id="${esc(id)}">${t}</button>`
const primary=(a,t)=>btn(a,t,'primary')
const tag=t=>`<div class="tag">${t}</div>`
const panel=s=>`<section class="panel">${s}</section>`
const textField=(id,t,max)=>`<label>${t}<input name="${id}" maxlength="${max}" required autocomplete="off"></label>`
const check=(id,t,on=false)=>`<label class="row">${t}<input type="checkbox" name="${id}" ${on?'checked':''}></label>`
const options=(id,t,items,value)=>`<label class="row">${t}<select name="${id}">${items.map(x=>`<option value="${x}" ${value===x?'selected':''}>${x||'Vapaa'}</option>`).join('')}</select></label>`
const link=(a,t)=>btn(a,t,'link')
function translateError(e){
 if(e.code==='PGRST202')return 'Moninpelin tietokanta odottaa asennusta. Yhden laitteen peli toimii normaalisti.'
 if(e.code==='23505')return 'Valinta on jo lukittu. Päivitetään tilanne.'
 if(e.code==='P0001')return e.message
 if(e.status===429||e.code==='over_request_rate_limit')return 'Liian monta liittymisyritystä. Yritä myöhemmin uudelleen.'
 if(e.message?.includes('fetch')||e.name==='TimeoutError')return 'Verkkovirhe. Tarkista yhteys ja yritä uudelleen.'
 return e.code?'Yhteys peliin epäonnistui ('+e.code+').':e.message||'Yhteys katkesi'
}
const home='<a href="./" class="link">← Etusivulle</a>'
const controls=(...buttons)=>`<div class="controls">${buttons.join('')}</div>`
const form=(op,fields,title)=>`<form id="${op}">${fields}<button class="primary" type="submit">${title}</button></form>`
function tell(t){
 const el=$('#toast')
 el.textContent=t;clearTimeout(alertTimer)
 alertTimer=setTimeout(()=>el.textContent='',4500)
}
function confirmAction(op,msg,id){
 modal.innerHTML=`<h3>${msg}</h3>${btn(op,'Vahvista','primary',id)}${link('cancel','Peruuta')}`
 modal.showModal()
}
function saved(){try{return localStorage.getItem(connectionKey)}catch{return null}}
function remember(id){try{if(id)localStorage.setItem(connectionKey,id);else localStorage.removeItem(connectionKey)}catch{}}
function custom(){
 try{return JSON.parse(localStorage.getItem('biisipeli.v1'))||{}}catch{return {}}
}
const topics={...packs,Omat:custom().custom||[]}
function startPage(){
 const create=params.has('multi')
 const joinCode=params.get('join')||params.get('display')||''
 const personal=screenMode?'':textField('name','Nimimerkki',22)+options('face','Hahmo',faces,faces[Math.floor(Math.random()*faces.length)])
 const config=panel(options('rounds','Kierroksia',Array.from({length:20},(_,i)=>i+1),5)+options('max','Pelaajaraja',[3,4,5,6,8,10,12,16,20],20)+
 '<label class="row">Arvaukset<select name="mode"><option value="each">Biisi kerrallaan</option><option value="all">Lopuksi</option></select></label>')+
 `<details><summary>Kategoriat</summary>${Object.keys(topics).map((k,i)=>check('pack'+i,k+' · '+topics[k].filter(t=>!custom().off?.includes(t)).length,i===0)).join('')}</details>`+
 `<details><summary>Ajat ja säännöt</summary>${options('pick','Biisin valinta (s)',[30,60,90,120,0],60)}${options('listen','Kuuntelu (s)',[15,30,45,60,90,0],30)}${options('guess','Arvaaminen (s)',[10,20,30,60,90,120,0],20)}<small>Ajat ovat ohjeellisia. Isäntä vaihtaa vaihetta.</small>${check('bonus','Bonuspisteet')}${check('duplicates','Salli sama biisi')}${check('approve','Hyväksy liittyjät erikseen',true)}${check('play','Pelaan itse mukana',true)}</details>`
 const code=`<label>Pelikoodi<input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required autocomplete="off" value="${esc(joinCode.replace(/\D/g,'').slice(0,6))}"></label>`
 stage.innerHTML=tag('Moninpeli')+`<h2>${create?'Luo pelihuone':screenMode?'Yhteinen näyttö':'Liity peliin'}</h2>`+
 (saved()&&!joinCode?btn('resume','Palaa huoneeseen'):'')+
 form(create?'create':'join',(create?'':code)+personal+(create?config:''),create?'Luo huone →':screenMode?'Yhdistä näyttö':'Liity peliin →')+
 `<small>Käytä nimimerkkiä. Pelitiedot tallentuvat väliaikaisesti Supabaseen. Huone vanhenee 2 tunnin toimettomuuden jälkeen tai viimeistään 12 tunnissa.</small>`+home
}
function person(p){
 return (p.role==='display'?'🖥️':faces[p.face]||'🎧')+' '+esc(p.name)
}
const find=id=>room.people.find(p=>p.id===id)
const nameOf=id=>find(id)?person(find(id)):'–'
const active=()=>room.people.filter(p=>p.role==='player'&&p.status==='ok')
function roster(){
 const {people,phase,host,me}=room
 return `<div class="panel players">${people.filter(p=>p.status!=='out').map(p=>`<div class="row">
 <strong>${person(p)} ${p.host?'👑':''}${p.id===me?' (sinä)':''}</strong>
 ${p.away?'<small>Poissa</small>':''}
 ${p.status==='pending'?btn('approve','Hyväksy','',p.id):host&&p.id!==me&&p.role==='player'&&phase!=='lobby'?btn('askTransfer','Siirrä isännyys','',p.id):''}
 ${host&&p.id!==me?btn('askKick',p.status==='pending'?'Hylkää':'Poista','warn',p.id):''}</div>`).join('')}</div>`
}
function invite(){
 const url=new URL('./moninpeli.html',location.href)
 url.searchParams.set('join',room.code)
 return url.href
}
function lobby(){
 const qr=qrcode(0,'M')
 qr.addData(invite());qr.make()
 const c=room.code,host=room.host
 return `<div class="lobby"><div>${tag(room.locked?'Huone on lukittu':'Liity pelikoodilla')}<div class="pin">${c.slice(0,3)} ${c.slice(3)}</div></div>
 ${room.locked?'':`<div class="qr">${qr.createSvgTag({cellSize:5,margin:20,scalable:true})}</div>`}</div>`+
 (!room.locked?link('invite','Kopioi kutsulinkki'):'')+
 tag(`Pelaajat ${room.total} / ${room.settings.max}`)+roster()+
 (host?primary('draw','Aloita peli →')+controls(btn('lock',room.locked?'Avaa huone':'Lukitse huone',''),btn('pin','Vaihda koodi','')):'<p>Odotetaan, että isäntä aloittaa pelin.</p>')
}
function progress(){
 return panel(`<h3>${room.done} / ${room.total} valmiina</h3><progress value="${room.done}" max="${room.total}"></progress>`)
}
function vote(){
 const choices=room.people.filter(p=>room.options.includes(p.id)&&p.id!==room.me)
 const one=room.settings.mode==='each'
 return form('vote',room.tracks.map(t=>panel(`<h3>${esc(t.title)}</h3><p>${esc(t.artist)}</p>`+
 (t.own?'<strong>Oma biisi</strong>':one?`<div class="choose">${choices.map(p=>btn('select',person(p),'',p.id)).join('')}</div><input type="hidden" name="${t.ord}">`:
 `<select class="vote" name="${t.ord}" required><option value="">Valitse pelaaja</option>${choices.map(p=>`<option value="${p.id}">${person(p)}</option>`).join('')}</select>`))).join(''),one&&room.tracks[0].own?'Olen valmis':'Lukitse arvaukset')
}
function scoreBoard(){
 const ranking=active().sort((a,b)=>b.points-a.points)
 const final=room.phase==='final'
 let html=final?`<div class="big">🏆</div><h2>${ranking.filter(p=>p.points===ranking[0].points).map(person).join(', ')}</h2>`:'<h2>Pistetilanne</h2>'
 html+=panel(ranking.map(p=>`<div class="row"><b>${ranking.findIndex(x=>x.points===p.points)+1}.</b><strong>${person(p)}</strong><b>${p.points} p</b></div>`).join(''))
 if(final){
  const awards=[['Ihmistuntija',p=>room.summary.filter(s=>s.correct.includes(p.id)).length],['Yksityisetsivä',p=>room.summary.filter(s=>s.correct.length===1&&s.correct[0]===p.id).length],['Avoin kirja',p=>room.summary.filter(s=>s.owner===p.id).reduce((a,s)=>a+s.correct.length,0)],['Salaperäisin',p=>room.summary.filter(s=>s.owner===p.id&&!s.correct.length).length]]
  html+=panel(awards.map(([label,count])=>{
   const high=Math.max(...ranking.map(count))
   return high>0?`<p>${label} · ${high}<br><strong>${ranking.filter(p=>count(p)===high).map(person).join(', ')}</strong></p>`:''
  }).join(''))+`<details><summary>Kaikki biisit</summary>${room.summary.map(t=>`<p class="list">${esc(t.title)} – ${esc(t.artist)} · ${nameOf(t.owner)}</p>`).join('')}${btn('list','Kopioi biisilista')}</details>`
 }else if(room.host)html+=(room.round<room.settings.rounds?primary('draw','Seuraava kierros'):'')+btn('end','Lopputulokset')
 return html
}
function play(){
 const r=room,host=r.host
 const song=`<h2>${esc(r.title)}</h2><p>${esc(r.artist)}</p>`
 const track=tag(`Biisi ${r.pos} / ${r.size}`)
 const ready=r.sent?'<h3 class="yes">✓ Lukittu</h3>':''
 switch(r.phase){
 case 'lobby':return lobby()
 case 'draw':return tag('Kategoria')+`<div class="draw"><h2>${esc(r.topic)}</h2></div>`+(host?primary('pick','Aloita biisivalinnat')+link('draw','↻ Arvo uudelleen'):'')
 case 'pick':return `<h2>${esc(r.topic)}</h2>`+(r.playing&&!r.sent?form('song',textField('title','Biisin nimi',100)+textField('artist','Artisti',100),'Lukitse biisi'):ready)+progress()+
 (host?primary(r.done===r.total?'listen':'askListen','Kuuntele biisit →'):'')
 case 'listen':return track+'<div class="record"></div>'+song+(host?`<div class="hostbox">${tag('Isännän soittovuoro')}${btn('copy','Kopioi hakuteksti')}<small>Soita kappale musiikkisovelluksessa. Pysäytä musiikki ennen jatkamista.</small>${r.settings.listen?btn('timer','Käynnistä ajastin'):''}
 ${primary('heard',r.settings.mode==='all'&&r.pos<r.size?'Seuraava biisi':'Siirry arvaamaan')}</div>`:'<p>Kuuntele ja mieti, kuka valitsi biisin.</p>')
 case 'vote':return '<h2>Kenen biisi?</h2>'+(r.playing&&!r.sent?vote():ready)+progress()+(host?primary(r.done===r.total?'show':'askShow',r.settings.mode==='each'&&r.pos<r.size?'Seuraava biisi':'Paljasta vastaukset'):'')
 case 'reveal':return track+song+`<div class="pop">${tag('Biisin valitsi')}<h2>${nameOf(r.owner)}</h2></div>`+
 panel(active().filter(p=>p.id!==r.owner).map(p=>`<div class="row"><strong>${person(p)}</strong><span>${nameOf(r.votes[p.id])}</span>${r.votes[p.id]===r.owner?'<b class="yes">+1</b>':'<b class="no">0</b>'}</div>`).join(''))+
 (host?primary('next',r.pos<r.size?'Seuraava paljastus':'Pisteet'):'')
 case 'board':case 'final':return scoreBoard()
 }
}

function tick(){
 if($('#time'))$('#time').textContent=Math.max(0,Math.ceil((room.deadline-Date.now()-offset)/1000))+' s'
}
function paint(){
 const r=room
 if(r.phase==='pending'){
  stage.innerHTML=tag('Liittymispyyntö lähetetty')+'<h2>Odotetaan isäntää</h2>'+link('leave','Peruuta liittyminen')
  return
 }
 const tv=find(r.me)?.role==='display'
 document.body.classList.toggle('tv',tv)
 const context=[r.room,r.phase,r.round,r.pos,r.sent].join('/')
 const retain=context===stage.dataset.context
 const values=retain?[...stage.querySelectorAll('input,select')].map(e=>[e.name,e.value]):[]
 const selected=retain?$('[aria-pressed=true]')?.dataset.id:null
 const focused=document.activeElement?.name
 const details=retain&&$('details')?.open
 if(!retain){modal.close();window.scrollTo(0,0)}
 stage.dataset.context=context
 const middle=!['lobby','final'].includes(r.phase)
 const info=middle?tag(`Kierros ${r.round} / ${r.settings.rounds}`+(!['pick','draw'].includes(r.phase)?' · '+esc(r.topic):'')):''
 stage.innerHTML=info+(r.deadline&&!r.paused?'<output id="time"></output>':'')+
 (r.paused?'<h2>Peli on tauolla</h2>':play())+
 (r.host&&middle?controls(btn('pause',r.paused?'Jatka peliä':'Tauko',''),r.deadline?btn('extra','+30 s',''):'')+`<details><summary>Hallinnoi pelaajia</summary>${roster()}</details>`:'')+
 (r.canClaim?btn('claim','Ota isännyys'):'')+
 (tv?link('full','Koko näyttö'):'')+
 (r.host?link('askClose','Sulje pelihuone'):link('askLeave','Poistu huoneesta'))
 if(details&&$('details'))$('details').open=true
 for(const el of stage.querySelectorAll('input,select')){
  const val=values.find(([k])=>k===el.name)
  if(val)el.value=val[1]
  if(focused===el.name)el.focus({preventScroll:true})
 }
 if(selected)for(const button of stage.querySelectorAll('[data-action=select]'))button.setAttribute('aria-pressed',String(button.dataset.id===selected))
 tick()
}
function schedule(){
 clearTimeout(poll)
 // Recheck the lobby even if the first change arrived before the subscription.
 const joining=['pending','lobby'].includes(room?.phase)
 if(watchId)poll=setTimeout(refresh,joining?3000:realtime?16000:3500)
}
function refresh(){
 if(!watchId||document.hidden)return
 if(busy){resync=true;return}
 request('state',{room:watchId})
}
function subscribe(){
 if(channel)return
 channel=sup.channel('game-'+watchId).on('postgres_changes',{event:'UPDATE',schema:'public',table:'biisi_updates',filter:'id=eq.'+watchId},refresh).subscribe(s=>{
  realtime=s==='SUBSCRIBED'
  if(realtime)refresh()
  else schedule()
 })
}
async function request(op,args={}){
 if(busy){
  if(busy==='state'&&op!=='state'&&room&&!queued)queued={op,args,seq:room.seq}
  return
 }
 busy=op
 clearTimeout(poll)
 const start=Date.now()
 if(op!=='state')statusEl.textContent='Hetki…'
 try{
  if(!sup)throw Error('Moninpelin yhteyttä ei ole vielä määritetty.')
  const session=await sup.auth.getSession()
  if(session.error)throw session.error
  if(!session.data.session){
   const {error}=await sup.auth.signInAnonymously()
   if(error)throw error
  }
  const {data,error}=await sup.rpc('biisipeli',{op,args:{room:room?.room,seq:room?.seq,...args}}).abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
  if(data.expired){
   if(saved()===watchId||saved()===args.room)remember(null)
   watchId=null
   if(channel)sup.removeChannel(channel)
   stage.innerHTML='<h2>'+esc(data.error||'Poistuit huoneesta')+'</h2>'+home
   statusEl.textContent='Moninpeli'
   return
  }
  if(data.error)throw Error(data.error)
  room=data
  watchId=room.room;remember(watchId)
  if(location.search!=='?resume')history.replaceState(null,'','?resume')
  subscribe()
  if(room.clock)offset=room.clock-(start+Date.now())/2
  statusEl.textContent=room.host?'👑 Isäntä':room.phase==='pending'?'Odotetaan':room.playing?find(room.me)?.name:'Yhteinen näyttö'
  const stamp=JSON.stringify({...room,clock:0})
  if(stamp!==lastPaint){paint();lastPaint=stamp}
 }catch(e){
  statusEl.textContent=op==='state'?'Yhdistetään…':'Tarkista valinta'
  if(op!=='state'||!room)tell(translateError(e))
  if(room&&op!=='state')resync=true
  if(op==='state'&&!room)stage.innerHTML=btn('resume','Yhdistä uudelleen')+home
 }finally{
  busy=false
  schedule()
  const next=queued
  queued=null
  if(next&&watchId&&next.seq===room?.seq)request(next.op,next.args)
  else if(resync){resync=false;setTimeout(refresh,100)}
 }
}
async function copy(t){
 try{await navigator.clipboard.writeText(t);tell('Kopioitu')}
 catch{modal.innerHTML=`<textarea readonly>${esc(t)}</textarea>`+link('cancel','Sulje');modal.showModal();$('textarea').select()}
}
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target
 if(!form.reportValidity())return
 const values=Object.fromEntries(new FormData(form))
 const {name,code,title,artist}=values
 const face=faces.indexOf(values.face)
 if(form.id==='join')return request('join',{name,face,code,role:screenMode?'display':'player'})
 if(form.id==='create'){
  const settings={mode:values.mode}
  for(const k of ['max','rounds','listen','pick','guess'])settings[k]=Number(values[k])
  for(const k of ['approve','bonus','duplicates'])settings[k]=!!values[k]
  const deck=Object.values(topics).flatMap((t,i)=>values['pack'+i]?t:[]).filter(t=>!custom().off?.includes(t))
  if(deck.length<settings.rounds)return tell('Valitse lisää kategorioita.')
  return request('create',{name,face,settings,deck,role:values.play?'player':'director'})
 }
 if(form.id==='song')return request('song',{title,artist})
 if(form.id==='vote'){
  if(Object.values(values).some(x=>!x))return tell('Valitse ensin pelaaja.')
  if(new Set(Object.values(values)).size!==Object.keys(values).length)return tell('Valitse jokainen pelaaja vain kerran.')
  request('vote',{votes:values})
 }
})
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-action]')
 if(!button)return
 const {action:a,id}=button.dataset
 modal.close()
 switch(a){
 case 'resume':watchId=saved();return refresh()
 case 'full':return document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
 case 'select':
  for(const b of document.querySelectorAll('[data-action=select]'))b.setAttribute('aria-pressed',String(b===button))
  $('input[type=hidden]').value=id
  return
 case 'list':return copy(room.summary.map(t=>t.artist+' – '+t.title).join('\n'))
 case 'invite':return copy(invite())
 case 'copy':return copy(room.artist+' '+room.title)
 case 'askClose':return confirmAction('close','Suljetaanko peli kaikilta ja poistetaanko huoneen tiedot?')
 case 'askLeave':return confirmAction('leave','Poistutko pelistä? Et pääse takaisin samaan huoneeseen.')
 case 'askKick':return confirmAction('kick','Poistetaanko '+nameOf(id)+'?',id)
 case 'askTransfer':return confirmAction('transfer','Siirretäänkö isännyys pelaajalle '+nameOf(id)+'?',id)
 case 'askListen':return confirmAction('listen','Jatketaanko ilman puuttuvia valintoja? Mukana täytyy olla ainakin kolme biisiä.')
 case 'askShow':return confirmAction('show','Jatketaanko ilman puuttuvia vastauksia?')
 case 'cancel':return
 default:request(a,{pid:id})
 }
})
window.addEventListener('online',refresh)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
setInterval(tick,500)
if(params.has('resume')&&saved()){watchId=saved();refresh()}else startPage()
