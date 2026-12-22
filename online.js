'use strict'
const $=s=>document.querySelector(s)
const stage=$('#stage'), modal=$('#modal'), statusEl=$('#status')
const params=new URLSearchParams(location.search)
const screenMode=params.has('display')
const faces=Array.from('🦊🐼🐸🦁🐙🐯🐵🐶🐧🐥🐝🐳🐲🦄🐨🐰🐻🐷🐮🐱')
const connectionKey='kenen-online-v1'
let sup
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
 const joinCode=params.get('join')||params.get('display')||location.hash.slice(1)
 const personal=screenMode?'':textField('name','Nimimerkki',22)+options('face','Hahmo',faces,faces[Math.floor(Math.random()*faces.length)])
 const config=`<div id="presets">${presetButtons()}</div><div id="rules"></div>
 ${check('play','Osallistun itse peliin',true)}
 ${group('Tallenna omat asetukset','<label>Asetusten nimi<input id="profileName" maxlength="32" placeholder="Esim. Mökkipeli"></label>'+btn('saveProfile','Tallenna asetukset')+link('reset','Palauta oletusasetukset'))}`
 const code=`<label>Pelikoodi<input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" required autocomplete="off" value="${esc(joinCode.replace(/\D/g,'').slice(0,6))}"></label>`
 stage.innerHTML=`<h2>${create?'Luo pelihuone':screenMode?'Yhteinen näyttö':'Liity peliin'}</h2>`+
 '<small>Käytä nimimerkkiä. Supabase käsittelee pelitietoja tilapäisesti. <a class="privacy-link" href="tietosuoja.html">Tietosuoja ja omat tiedot</a></small>'+
 (saved()&&!joinCode?btn('resume','Palaa edelliseen huoneeseen'):'')+
 form(create?'create':'join',(create?'':code)+personal+(create?config:''),create?'Luo huone →':screenMode?'Yhdistä näyttö':'Liity peliin →')+
 home
 if(create)applyRules()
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
 url.search='?join'
 url.hash=room.code
 return url.href
}
function lobby(){
 const qr=qrcode(0,'M')
 qr.addData(invite());qr.make()
 const c=room.code,host=room.host
 return `<div class="lobby"><div>${tag(room.locked?'Huone on lukittu':'Liity pelikoodilla')}<div class="pin">${c.slice(0,3)} ${c.slice(3)}</div></div>
 ${room.locked?'':`<div class="qr">${qr.createSvgTag({cellSize:5,margin:20,scalable:true})}</div>`}</div>`+
 (!room.locked?link('invite','Kopioi kutsulinkki'):'')+
 tag(`Pelaajia ${room.total} / ${room.settings.max}`)+roster()+
 (host?primary('draw','Aloita peli →')+controls(btn('lock',room.locked?'Avaa huone':'Lukitse huone',''),btn('pin','Vaihda koodi','')):'<p>Isäntä aloittaa pelin, kun kaikki ovat mukana.</p>')
}
function progress(){
 return panel(`<h3>${room.done} / ${room.total} valmiina</h3><progress value="${room.done}" max="${room.total}"></progress>`)
}
function vote(){
 const choices=room.people.filter(p=>room.options.includes(p.id)&&p.id!==room.me)
 const one=room.settings.mode==='each'
 return (room.settings.hide?'<small>Arvaa myös oman biisisi kohdalla. Se vastaus jää salaan eikä vaikuta pisteisiin.</small>':'')+form('vote',room.tracks.map(t=>panel(`<h3>${esc(t.title)}</h3><p>${esc(t.artist)}</p>`+
 (t.own?'<strong>Oma biisi</strong>':one?`<div class="choose">${choices.map(p=>btn('select',person(p),'',p.id)).join('')}</div><input type="hidden" name="${t.ord}">`:
 `<select class="vote" name="${t.ord}" required><option value="">Valitse pelaaja</option>${choices.map(p=>`<option value="${p.id}">${person(p)}</option>`).join('')}</select>`))).join(''),one?(room.tracks[0].own?'Olen valmis':'Lukitse arvaus'):'Lukitse arvaukset')
}
function play(){
 const r=room,host=r.host,s=r.settings,all=s.mode==='all'
 const last=r.pos===r.size
 const next=all&&!last?'Seuraava biisi':'Siirry arvaamaan'
 const done=r.done===r.total
 const song=`<div class="track"><h2>${esc(r.title)}</h2><p>${esc(r.artist)}</p></div>`
 const number=tag(`Biisi ${r.index||r.pos} / ${r.size}`)
 const ready=action=>`<div class="locked"><strong>✓ ${action}</strong><small>${done?'Kaikki ovat valmiina.':'Odotetaan muita pelaajia.'}</small></div>`
 switch(r.phase){
 case 'lobby':return lobby()
 case 'draw':return tag('Kierroksen tehtävä')+`<div class="draw"><h2>${esc(r.topic)}</h2></div>`+(host?primary('pick','Aloita biisien valinta')+(s.reroll?link('draw','↻ Arvo uudelleen'):''):'<p>Mieti tehtävään sopiva biisi.</p>')
 case 'pick':return `<h2 class="question">${esc(r.topic)}</h2>`+
 (r.playing?(!r.sent||editing&&!r.ready?
 form('song',textField('title','Biisin nimi',100)+textField('artist','Artisti',100),r.sent?'Tallenna muutos':'Vahvista biisi')+(editing?link('undoEdit','Peruuta muokkaus'):''):
 ready('Biisi valittu')+(s.edit&&!r.ready?link('edit','Muokkaa omaa biisiä'):'')+
 (editing&&r.ready?'<p>Kaikki ehtivät vastata. Alkuperäinen valinta jäi voimaan.</p>':'')):'')+
 progress()+(host&&r.done>=3?btn(done?'listen':'askListen',done?'Kuuntele biisit →':'Jatka nykyisillä biiseillä',done?'primary':'link'):'')
 case 'listen':return number+'<div class="record"></div>'+song+(host?
 `<div class="playtools">${btn('copy','Kopioi hakuteksti')}${s.listen?btn('timer',r.deadline?'Käynnistä uudelleen':'Ajastin · '+s.listen+' s'):''}</div>`+
 `<small>${s.autoListen&&s.listen?'Käynnistä ajastin, kun musiikki soi. Peli etenee ajan päättyessä.':'Soita biisi musiikkisovelluksessa ja pysäytä se itse. Jatka tästä, kun olette valmiita.'}</small>`+
 primary('heard',next+' →')+(s.skip?link('askSkip','Ohita tämä biisi'):''):'<p>Kuuntele ja mieti, kuka valitsi biisin.</p>')
 case 'vote':return (all?'':number)+'<h2>Kenen biisi?</h2>'+(r.playing&&!r.sent?vote():r.playing?ready('Vastaus lukittu'):all?'':song)+progress()+
 (host?btn(done?'show':'askShow',!done?'Jatka odottamatta muita':!all&&!last?'Seuraava biisi →':'Paljasta vastaukset →',done?'primary':'link'):'')
 case 'reveal':return number+song+verdict()+(host?primary('next',r.index<r.size?'Seuraava paljastus →':'Näytä pisteet →'):'')
 case 'board':case 'final':return scoreBoard()
 }
}
function gameFrame(r,tv,middle){
 const inTie=!!r.finalists
 const phase={draw:'Arvonta',pick:'Biisin valinta',listen:'Kuuntelu',vote:'Arvaus',reveal:'Paljastus',board:'Pisteet'}
 const header=middle?`<div class="phase"><strong>${phase[r.phase]}</strong><span>${inTie?'Ratkaisukierros':'Kierros '+r.round+(r.settings.rounds?' / '+r.settings.rounds:'')}</span>${r.host?btn('pause',r.paused?'Jatka':'Tauko','compact'):''}</div>`:''
 const topic=['listen','vote','reveal'].includes(r.phase)?`<div class="topic">${esc(r.topic)}</div>`:''
 const timer=clockPlan(r)?`<div class="count"><output id="time"></output>${r.deadline&&r.host&&!r.ready?btn('extra','+30 s','compact'):''}</div>`:''
 const main=r.paused?'<h2>Peli on tauolla</h2>':play()
 const aside=tv&&middle&&r.settings.tvScores&&!['board'].includes(r.phase)&&!r.paused
 const admin=r.host&&middle?group('Pelaajat ja asetukset',roster()+(!r.paused?btn('paceForm','Muuta pelin tahtia'):'')+link('askClose','Sulje pelihuone')):''
 const foot=controls(btn('device','Oma laite','plain'),tv?btn('full','Koko näyttö','plain'):'',r.host?(middle?'':btn('askClose','Sulje huone','plain')):btn('askLeave','Poistu','plain'))
 return header+topic+(inTie&&middle?`<small>Voitosta kilpailevat ${r.finalists.map(nameOf).join(', ')}</small>`:'')+timer+
 `<div class="${aside?'tvgrid':''}"><section class="scene scene-${r.phase}">${main}</section>${aside?`<aside><h3>Pisteet</h3>${ranking(false)}</aside>`:''}</div>`+
 (r.canClaim?btn('claim','Ryhdy isännäksi'):'')+admin+foot
}
function paint(){
 const r=room
 if(r.phase==='pending'){
  stage.innerHTML=tag('Liittymispyyntö lähetetty')+'<h2>Odotetaan isäntää</h2>'+link('leave','Peruuta liittyminen')
  return
 }
 const tv=find(r.me)?.role==='display'
 document.body.classList.toggle('tv',tv)
 const context=[r.room,r.match,r.phase,r.round,r.pos,r.sent,r.paused].join('/')
 const retain=context===stage.dataset.context
 const values=retain?[...stage.querySelectorAll('input,select')].map(e=>[e.name,e.value]):[]
 const selected=retain?$('[aria-pressed=true]')?.dataset.id:null
 const focused=document.activeElement?.name
 const selection=document.activeElement?.selectionStart
 const draftForm=retain&&r.phase==='pick'&&!r.ready?$('#song'):null
 const details=retain&&$('details')?.open
 if(!retain){modal.close();editing=false;window.scrollTo(0,0)}
 stage.dataset.context=context
 const middle=!['lobby','final'].includes(r.phase)
 stage.innerHTML=gameFrame(r,tv,middle)
 if(draftForm&&$('#song'))$('#song').replaceWith(draftForm)
 else restoreDraft()
 effects(context,retain)
 if(details&&$('details'))$('details').open=true
 for(const el of stage.querySelectorAll('input,select')){
  const val=values.find(([k])=>k===el.name)
  if(val)el.value=val[1]
  if(focused===el.name){
   el.focus({preventScroll:true})
   if(selection!=null&&el.type==='text')el.setSelectionRange(selection,selection)
  }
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
async function playRequest(op,args){
 if(!projectURL||!publishableKey)throw Error('Moninpelin yhteyttä ei ole vielä määritetty.')
 sup??=supabase.createClient(projectURL,publishableKey,{auth:{detectSessionInUrl:false}})
 const entering=op==='create'||op==='join'
 const expired={expired:true,error:'Peli-istunto on päättynyt.'}
 const session=await sup.auth.getSession()
 if(session.error&&!['refresh_token_not_found','session_not_found','user_not_found'].includes(session.error.code))throw session.error
 let loggedIn=!!session.data?.session
 for(let attempt=0;attempt<2;attempt++){
  if(!loggedIn){
   if(!entering)return expired
   const {error}=await sup.auth.signInAnonymously()
   if(error)throw error
  }
  const {data,error}=await sup.rpc('biisipeli',{op,args:{room:room?.room,seq:room?.seq,...args}}).abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
  if(!data.deleted)return data
  // Edellisen huoneen tunnus on jo poistettu, vaikka JWT ei ole vielä vanhentunut.
  await sup.auth.signOut({scope:'local'})
  if(!loggedIn||!entering)return expired
  loggedIn=false
 }
 return expired
}
function exitRoom(data){
 if(watchId&&saved()===watchId){
  remember(null)
  try{localStorage.removeItem('kb-last-active')}catch{}
 }
 if(watchId)try{removeGameDrafts(watchId)}catch{}
 watchId=null;room=null;queued=null;editing=false;lastPaint='';wake()
 if(channel)sup.removeChannel?.(channel)
 channel=null;realtime=false
 modal.close();modal.replaceChildren()
 stage.innerHTML='<h2>'+esc(data.error||'Poistuit huoneesta')+'</h2>'+home
 statusEl.textContent='Moninpeli'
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
  const data=await playRequest(op,args)
  if(data.expired)return exitRoom(data)
  if(data.error)throw Error(data.error)
  if(data.phase!=='pick'){try{removeGameDrafts(data.room)}catch{}}
  room=data
  if(room.settings)room.settings={...standard,auto:false,autoNext:false,autoReveal:false,hide:false,tie:false,skip:false,edit:false,...room.settings}
  watchId=room.room;remember(watchId);setLocal('last-active',Date.now())
  if(location.search!=='?resume')history.replaceState(null,'','?resume')
  subscribe()
  if(room.clock)offset=room.clock-(start+Date.now())/2
  statusEl.textContent=room.host?'👑 '+find(room.me)?.name+' · isäntä':room.phase==='pending'?'Odotetaan':room.playing?find(room.me)?.name:'Yhteinen näyttö'
  const stamp=JSON.stringify({...room,clock:0})
  if(stamp!==lastPaint||op==='song'){if(op==='song'){editing=false;try{sessionStorage.setItem('saved/'+draftKey(),JSON.stringify([args.title,args.artist]))}catch{}}paint();lastPaint=stamp}
 }catch(e){
  statusEl.textContent=op==='state'?'Yhdistetään…':'Tarkista valinta'
  if(op!=='state'||!room){if(modal.open)modal.close();tell(translateError(e))}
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
 if(form.id==='create'||form.id==='rematch'){
  const {settings,deck,packsOn}=readRules(form)
  if(deck.length<Math.max(settings.rounds,1))return tell('Valitse lisää kategorioita.')
  setLocal('lastPacks',packsOn)
  if(form.id==='rematch'){modal.close();return request('rematch',{settings,deck})}
  return request('create',{name,face,settings,deck,role:values.play?'player':'director'})
 }
 if(form.id==='pace'){modal.close();return request('pace',{settings:readRules(form,true).settings})}
 if(form.id==='song'){rememberDraft();return request('song',{title,artist})}
 if(form.id==='vote'){
  if(Object.values(values).some(x=>!x))return tell('Valitse ensin pelaaja.')
  if(!room.settings.hide&&new Set(Object.values(values)).size!==Object.keys(values).length)return tell('Valitse jokainen pelaaja vain kerran.')
  request('vote',{votes:values})
 }
})
document.addEventListener('click',e=>{
 const button=e.target.closest('[data-action]')
 if(!button)return
 const {action:a,id}=button.dataset
 modal.close()
 switch(a){
 case 'preset':return applyRules({...standard,...presets[+id][1]},[0],+id)
 case 'reset':return applyRules()
 case 'saveProfile':return saveProfile()
 case 'removeProfile':profiles.splice(+id,1);setLocal('profiles',profiles);$('#presets').innerHTML=presetButtons();return
 case 'loadProfile':return applyRules({...standard,...profiles[id].settings},profiles[id].packsOn,-1)
 case 'edit':editing=true;paint();return
 case 'undoEdit':try{const old=sessionStorage.getItem('saved/'+draftKey());if(old)sessionStorage.setItem(draftKey(),old)}catch{}editing=false;paint();return
 case 'device':return deviceOptions()
 case 'paceForm':
  modal.innerHTML='<h3>Pelin tahti</h3>'+form('pace',rulesForm(room.settings,'pace'),'Tallenna muutokset')+link('cancel','Peruuta')
  return modal.showModal()
 case 'newRules':
  modal.innerHTML='<h3>Uusi peli samassa huoneessa</h3><p>Edellisen pelin tulokset poistuvat, kun palaatte aulaan.</p>'+form('rematch',rulesForm(room.settings,'rematch',getLocal('lastPacks',[0])),'Palaa aulaan')+link('cancel','Peruuta')
  return modal.showModal()
 case 'askReplay':return confirmAction('rematch','Nollataanko pisteet ja biisit? Pelaajat ja pelikoodi säilyvät.')
 case 'askSkip':return confirmAction('skip','Ohitetaanko biisi? Sitä ei lasketa pisteisiin eikä tilastoihin.')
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
 case 'askKick':return confirmAction('kick','Poistetaanko pelaaja '+nameOf(id)+'?',id)
 case 'askTransfer':return confirmAction('transfer','Siirretäänkö isännyys pelaajalle '+nameOf(id)+'?',id)
 case 'askListen':return confirmAction('listen','Kaikki eivät ole vielä valinneet biisiä. Jatketaanko silti?')
 case 'askShow':return confirmAction('show','Kaikki eivät ole vielä vastanneet. Jatketaanko silti?')
 case 'cancel':return
 default:request(a,{pid:id})
 }
})
if('BroadcastChannel' in window){
 const bus=new BroadcastChannel('biisipeli-delete')
 bus.onmessage=e=>{
  if(e.data!=='reset')return
  try{removeGameDrafts()}catch{}
  location.replace('./')
 }
}
window.addEventListener('online',refresh)
document.addEventListener('visibilitychange',refresh)
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
setInterval(tick,500)
if(params.has('resume')&&saved()){watchId=saved();refresh()}else startPage()
