'use strict'
const $=q=>document.querySelector(q), stage=$('#stage'), modal=$('#modal')
const animals=Array.from('🦊🐼🐸🦁🐙🐯🐵🐶🐧🐥🐝🐳🐲🦄🐨🐰🐻🐷🐮🐱')
const key='biisipeli.v1'
let data,previous
try{previous=localStorage.getItem(key);data=JSON.parse(previous)}catch{}
data??={custom:[],off:[],teams:[],past:[],sound:true,motion:true}
data.off=currentExclusions(data.off)
function lastRoom(){
 try{
  const time=Number(localStorage.getItem('kb-last-active'))
  return localStorage.getItem('kenen-online-v1')&&Date.now()-time<7200000
 }catch{return false}
}
if(data.game?.phase==='final')data.game=null
let g=data.game,screen='home',timer,ctx,toastId,warning=false
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function toast(t){
 $('#toast').textContent=t
 clearTimeout(toastId)
 toastId=setTimeout(()=>$('#toast').textContent='',3200)
}
function save(){
 try{
  // Vanhentunut välilehti ei saa palauttaa poistettuja tietoja.
  if(localStorage.getItem(key)!==previous)return
  const next=JSON.stringify(data.game?.phase==='final'?{...data,game:null}:data)
  if(previous===null&&!data.game&&data.custom.length===0&&data.off.length===0&&data.sound&&data.motion&&!data.keepHistory)return
  if(next!==previous){localStorage.setItem(key,next);previous=next}
 }
 catch{if(!warning){warning=true;toast('Tallennus ei onnistu. Pidä sivu auki.')}}
}
const paths={sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1m0 3h.01',play:'M6 4l13 8-13 8z',book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',stack:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',history:'M3 11a9 9 0 1 1 2 7 M3 4v7h6 M12 7v5l4 2',users:'M15 21v-2a6 6 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 4 0 7m0 3q5 1 5 7',phone:'M6 4q0-2 2-2h8q2 0 2 2v16q0 2-2 2H8q-2 0-2-2z M11 18h2',arrow:'M3 12h17m-7-7 7 7-7 7'}
const icon=k=>`<svg width="21" height="21" viewBox="0 0 24 24" fill="${k==='play'?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
const btn=(a,t,c='',extra='')=>`<button data-a="${a}" class="${c}" ${extra}>${t}</button>`
const go=(a,t)=>btn(a,t+icon('arrow'),'primary')
const back=(a,t='Takaisin')=>btn(a,'← '+t,'link')
const tag=t=>`<div class="tag">${t}</div>`
const head=(t,sub='')=>`<h2>${t}</h2>${sub?`<p>${sub}</p>`:''}`
const input=(id,ph,max=90,val='')=>`<input id="${id}" maxlength="${max}" autocomplete="off" spellcheck="false" placeholder="${ph}" value="${esc(val)}">`
const check=(id,t,on)=>`<label class="row">${t}<input type="checkbox" id="${id}" ${on?'checked':''}></label>`
const select=(id,t,items,v)=>`<label class="row">${t}<select id="${id}">${items.map(([x,s])=>`<option value="${x}" ${v==x?'selected':''}>${s}</option>`).join('')}</select></label>`
const person=p=>g.players[p].face+' '+esc(g.players[p].name)
const panel=s=>`<div class="panel">${s}</div>`
function pop(t,s){
 modal.innerHTML=btn('close','×','x','aria-label="Sulje"')+head(t)+s
 modal.showModal()
}
function sound(freq=440){
 if(!data.sound)return
 try{
 ctx??=new AudioContext()
 if(ctx.state==='suspended')ctx.resume()
 const o=ctx.createOscillator(),gain=ctx.createGain()
 o.frequency.value=freq
 o.connect(gain);gain.connect(ctx.destination)
 gain.gain.value=.06
 gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.38)
 o.start();o.stop(ctx.currentTime+.4)
 }catch{}
}
function tools(){
 $('#tools').innerHTML=btn('audio',icon(data.sound?'sound':'mute'),'circle',`aria-label="Äänet ${data.sound?'päällä':'pois'}"`)+btn('help',icon('help'),'circle','aria-label="Peliohjeet"')
}
function home(){
 return `<div class="hero"><section>${tag('<b class="bars">ıΙⅢΙı</b> Musiikkiseurapeli')}
 <h1>Kenen<br><em>biisi?</em></h1>
 <p>Valitkaa biisit salaa ja arvatkaa, kuka valitsi minkäkin.</p>
 <div class="facts">${icon('users')} 3–20 pelaajaa <i></i>${icon('phone')} Yksi tai monta laitetta</div>
 <div class="menu">${lastRoom()?go('reconnect','Palaa moninpeliin'):''}${g?go('resume','Jatka peliä'):''}${btn('new',icon('play')+' Yksi laite'+icon('arrow'),g?'secondary':'primary')}
 <div class="twins">${btn('multi',icon('users')+'Luo moninpeli')}${btn('join',icon('phone')+'Liity peliin')}</div>
 <div class="twins">${btn('help',icon('book')+'Peliohjeet')}${btn('bank',icon('stack')+'Kategoriat')}</div>
 ${btn('display','Avaa yhteinen näyttö','link')}
 <a class="privacy-link" href="tietosuoja.html">Tietosuoja ja omat tiedot</a>
 ${data.past.length?btn('past',icon('history')+' Pelihistoria','link'):''}</div></section>
 <img class="cover" src="cover.svg" alt=""></div>`
}
function roster(){
 const n=g.players.length
 return tag('1 / 2 • Uusi peli')+head('Pelaajat','Lisää 3–20 pelaajaa. Käyttäkää nimimerkkejä. Vaihda hahmoa napauttamalla sitä.')+
 `<form id="add">${input('name','Pelaajan nimi',22)}<button class="primary">Lisää</button></form>`+
 (n?panel(g.players.map(({face,name},i)=>`<div class="row">${btn('face'+i,face,'avatar','aria-label="Vaihda hahmoa"')}<strong>${esc(name)}</strong>${btn('del'+i,'×','x','aria-label="Poista pelaaja"')}</div>`).join('')):'')+
 (data.teams.length?`<details><summary>Viimeisimmät porukat</summary>${data.teams.map((team,i)=>btn('team'+i,esc(team.map(p=>p.name).join(', ')),'secondary')).join('')}</details>`:'')+
 check('keepHistory','Muista porukat ja tulokset tässä selaimessa',data.keepHistory)+
 btn('setup',`Jatka asetuksiin (${n})`+icon('arrow'),'primary',n<3?'disabled':'')+back('home','Etusivulle')
}
const packList=()=>({...packs,Omat:data.custom})
const enabled=(k,t,i)=>!data.off.includes(t)&&g.chosen.includes(k)
function setup(){
 const secs=(id,t,list)=>select(id,t,[...list.map(i=>[i,i+' s']),[0,'Vapaa']],g[id])
 return tag('2 / 2 • Uusi peli')+head('Pelin asetukset')+panel(
 select('rounds','Kierroksia',Array.from({length:21},(_,i)=>[i,i===0?'Rajaton':({3:'3 • Pika',5:'5 • Normaali',10:'10 • Bileilta'})[i]||i]),g.rounds)+
 secs('listen','Kuunteluaika',[15,30,45,60,90])+
 select('mode','Arvaukset',[['all','Lopuksi'],['each','Jokaisen biisin jälkeen']],g.mode))+
 `<details open><summary>Kategoriapaketit</summary>${Object.entries(packList()).map(([k,v],i)=>check('k'+i,k+' · '+v.filter(t=>!data.off.includes(t)).length,g.chosen.includes(k))).join('')}${btn('bank','Muokkaa kategorioita','link')}</details>
 <details><summary>Lisäasetukset</summary>${secs('pick','Valinta-aika',[30,60,90])}${secs('guess','Arvausaika',[10,20,30,60,90])}<small>Ajat ovat ohjeellisia. Musiikki pysäytetään itse.</small>
 ${check('bonus','Bonuspisteet',g.bonus)}${check('duplicates','Salli sama biisi useamman kerran',g.duplicates)}${check('reroll','Salli uudelleenarvonta',g.reroll)}${check('motion','Animaatiot',data.motion)}${check('sound','Ääniefektit',data.sound)}</details>`+go('start','Aloita peli')+back('players')
}
function bank(){
 return head('Kategoriat','Valitse seuraavissa peleissä käytettävät tehtävät.')+
 `<form id="custom">${input('topic','Oma kategoria',150)}<button class="primary">Lisää</button></form>`+
 Object.entries({Omat:data.custom,...packs}).map(([k,v],i)=>`<details ${i===data.open?'open':''}><summary>${k} · ${v.length}</summary>${v.map((t,j)=>`<div class="row">${check('topic-'+i+'-'+j,esc(t),!data.off.includes(t))}${i?'':btn('edit'+j,'Muokkaa','link')+btn('remove'+j,'×','x')}</div>`).join('')}</details>`).join('')+back(g?.phase==='setup'?'setup':'home')
}

function clock(){
 return `<div class="clock"><output id="time"></output>${screen==='listen'?btn('tick',g.end?'Tauko':'Käynnistä ajastin','secondary'):''}</div>`
}
const title=s=>`<h3>${esc(s.title)}</h3><span>${esc(s.artist)}</span>`
const hand=()=>tag(`${g.phase==='pass'?'Biisin valinta':'Arvaus'} • ${g.turn+1} / ${g.players.length}`)+head('Seuraavana vuorossa')+
 `<div class="big">${g.players[g.turn].face}</div>${head(esc(g.players[g.turn].name),'Muut katsovat poispäin.')}`+go('ready','Olen valmis')
function choose(){
 return tag(person(g.turn))+head('Valitse biisi',esc(g.topic))+
 `<form id="song">${panel(`<label>Kappale${input('songName','Kappaleen nimi',100,g.draft?.[0])}</label><label>Artisti${input('artist','Artistin nimi',100,g.draft?.[1])}</label>`)}
 <small>Valinta pysyy salassa paljastukseen asti.</small><button class="primary">Vahvista valinta</button></form>`+(g.pick?clock():'')
}
function listen(){
 const s=g.songs[g.idx]
 return tag(`Biisi ${g.idx+1} / ${g.songs.length}`)+`<div class="record"></div>`+head(esc(s.title),esc(s.artist))+
 btn('copy','Kopioi hakuteksti','secondary')+`<p>Hae ja soita kappale itse Spotifyssa. Pysäytä musiikki ennen jatkamista.</p>`+
 (g.listen?clock():'')+go('heard',g.mode==='each'||g.idx===g.songs.length-1?'Siirry arvaamaan':'Seuraava biisi')
}
function guess(){
 const p=g.turn,one=g.mode==='each'
 return tag(person(p))+head('Kenen biisi?',one?'Kuka valitsi tämän biisin?':'Yhdistä jokainen pelaaja yhteen biisiin. Voit vaihtaa valintoja ennen lukitusta.')+
 g.songs.map((s,k)=>one&&k!==g.idx?'':panel(title(s)+`<select aria-label="Biisin ${k+1} valitsija" data-v="${k}" ${p===s.p?'disabled':''}>
 <option value="">Valitse pelaaja</option>${g.players.map((_,i)=>i===p&&p!==s.p?'':`<option value="${i}" ${g.votes[p][k]===i?'selected':''}>${i===p?'Oma biisi':person(i)}</option>`).join('')}</select>`)).join('')+
 (g.guess?clock():'')+go('lock','Lukitse arvaukset')
}
function reveal(){
 const k=g.idx,s=g.songs[k],v=g.votes
 const count=v.filter((r,i)=>i!==s.p&&r[k]===s.p).length
 return tag(`Paljastus ${k+1} / ${v.length}`)+title(s)+`<div class="pop">${head(person(s.p),`Oikeita arvauksia ${count}/${v.length-1}`)}
 ${panel(v.map((r,i)=>i===s.p?'':`<div class="row"><strong>${person(i)}</strong><span>${person(r[k])}</span><b class="${r[k]===s.p?'yes':'no'}">${r[k]===s.p?'+1':'×'}</b></div>`).join(''))}</div>`+go('revealNext',k+1===v.length?'Pistetilanne':'Seuraava paljastus')
}
function awards(totals,pair){
 const names=ps=>ps.map(person).join(', ')
 function award(k,label,min=false){
  const n=Math[min?'min':'max'](...totals.map(t=>t[k]))
  return !n&&!min?'':`<p>${label} · ${n}<br><strong>${names(totals.filter(t=>t[k]===n).map(t=>t.p))}</strong></p>`
 }
 let best=0,pairs=[]
 pair.forEach((r,i)=>r.forEach((n,j)=>{
  if(i>=j)return
  const sum=n+pair[j][i]
  if(sum>best){best=sum;pairs=[]}
  if(sum===best)pairs.push(person(i)+' & '+person(j))
 }))
 return panel(`<h3>Erikoispalkinnot</h3>${award('right','Ihmistuntija')}${award('known','Salaperäisin',true)}${award('known','Avoin kirja')}${award('solo','Yksityisetsivä')}${award('perfect','Napakymppi')}${award('wrong','Syntipukki')}${award('right','Täysin hukassa',true)}${best?`<p>Sielunkumppanit · ${best}<br><strong>${pairs.join(', ')}</strong></p>`:''}`)
}
const playlist=()=>g.history.flatMap(r=>r.songs.map(s=>s.artist+' – '+s.title)).join('\n')
function board(){
 const {totals,pair}=stats(g),last=score(g.history.at(-1),g.bonus),final=screen==='final'
 const winners=totals.filter(t=>t.points===totals[0].points).map(t=>person(t.p))
 return (final?`<div class="big">🏆</div>`+head(winners.join(', '),winners.length>1?'Jaettu voitto!':'Pelin voittaja!'):head('Pistetilanne','Kierros '+g.history.length+' pelattu'))+
 panel(totals.map(({p,points})=>`<div class="row"><b>${totals.findIndex(t=>t.points===points)+1}.</b><strong>${person(p)}</strong>${final?'':`<span class="yes">+${last[p].points}</span>`}<b>${points} p</b></div>`).join(''))+
 (final?awards(totals,pair)+`<details><summary>Kaikki biisit</summary><p class="list">${esc(playlist())}</p>${btn('list','Kopioi lista','secondary')}</details>`+go('again','Pelaa samalla porukalla')+btn('finish','Etusivulle','secondary'):
 ((g.rounds&&g.rounds<=g.history.length)||!g.deck.length?go('end','Lopputulokset'):go('next','Seuraava kierros')+btn('end','Lopeta peli','link')))
}
const views={home,players:roster,setup,bank,pass:hand,passVote:hand,choose,listen,guess,reveal,board,final:board,
 draw:()=>tag('Kategorian arvonta')+`<div class="draw">${head(esc(g.topic))}</div>`+go('pick','Valitse biisit')+(g.reroll&&g.deck.length?btn('reroll','↻  Arvo uudelleen','link'):''),
 past:()=>head('Pelihistoria')+data.past.map(it=>`<details><summary>${esc(it.date)} · ${esc(it.winner)}</summary><p class="list">${esc(it.text)}</p></details>`).join('')+'<a class="privacy-link" href="tietosuoja.html">Hallitse ja poista historiaa</a>'+back('home')}
function updateTime(){
 const el=$('#time')
 if(!el)return
 const left=g.end?Math.max(0,Math.ceil((g.end-Date.now())/1000)):g.left
 el.textContent=left?`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:'Aika päättyi'
 if(!left&&g.end){g.end=0;g.left=0;save();sound(880);if(screen==='listen')$('[data-a=tick]').textContent='Uudestaan'}
}
function render(page=g.phase){
 clearInterval(timer)
 screen=page
 tools()
 document.body.classList.toggle('still',!data.motion)
 const active=!['home','past','bank','setup','players','board','final'].includes(page)
 stage.className=page==='home'?'home':'game'
 stage.innerHTML=(active?`<div class="progress">Kierros ${g.history.length+1}${g.rounds?' / '+g.rounds:''} ${page!=='draw'?`<small>${esc(g.topic)}</small>`:''}</div>`:'')+views[page]()
 if($('#time')){updateTime();timer=setInterval(updateTime,300)}
 if(page==='final'&&data.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(let i=0;i<60;i++){
   const x=document.createElement('i');x.className='confetti'
   x.style.cssText=`left:${Math.random()*98}%;background:hsl(${i*47} 95% 70%);animation-delay:${Math.random()}s`
   stage.append(x)
  }
 }
 window.scrollTo(0,0)
}
function step(page){
 g.phase=page
 if(['choose','guess','listen'].includes(page)){
  g.left=g[{choose:'pick',guess:'guess',listen:'listen'}[page]]
  g.end=page==='listen'||!g.left?0:Date.now()+1000*g.left
 }
 save();render()
}
function conceal(){
 if(g?.phase==='choose')g.phase='pass'
 if(g?.phase==='guess')g.phase='passVote'
 save()
}
function fresh(players=[]){
 g=data.game={players,history:[],rounds:5,listen:30,guess:0,pick:0,reroll:true,mode:'all',chosen:['Peruspaketti']}
 step('players')
}
function draw(){
 g.topic=g.deck.pop()
 g.songs=[];g.turn=0;g.idx=0;g.votes=[]
 step('draw')
 sound(520)
}
function start(){
 g.deck=mix(Object.entries(packList()).flatMap(([k,v])=>v.filter(t=>enabled(k,t))))
 if(!g.deck.length)return toast('Valitse paketti, jossa on tehtäviä.')
 if(g.rounds>g.deck.length)return toast('Lisää tehtäviä tai vähennä kierroksia.')
 if(data.keepHistory)data.teams=[structuredClone(g.players),...data.teams.filter(t=>JSON.stringify(t)!==JSON.stringify(g.players))].slice(0,5)
 draw()
}
async function copy(t){
 try{await navigator.clipboard.writeText(t);toast('Kopioitu leikepöydälle')}
 catch{pop('Kopioi teksti',`<textarea readonly>${esc(t)}</textarea>`);$('textarea').select()}
}

function action(a){
 if(a==='reconnect'){location.href='./moninpeli.html?resume';return}
 if(['multi','join','display'].includes(a)){location.href='./moninpeli.html?'+a;return}
 const i=Number(a.match(/\d+$/)?.[0])
 if(a==='close')return modal.close()
 if(a==='help')return pop('Peliohjeet',`<p><b>Yksi laite</b> · Lisätkää pelaajat ja kierrättäkää laitetta vuorotellen. Muut katsovat poispäin.</p>
 <p><b>Moninpeli</b> · Isäntä luo huoneen. Muut liittyvät omilla puhelimillaan QR-koodilla tai pelikoodilla. Samalla koodilla voi yhdistää myös yhteisen näytön.</p>
 <ol><li>Lukekaa tehtävä. Jokainen valitsee salaa biisin ja kirjoittaa sen nimen sekä artistin.</li>
 <li>Peli sekoittaa biisit. Isäntä kopioi hakutekstin, soittaa biisin musiikkisovelluksesta ja pysäyttää sen itse. Oletuksena isäntä päättää, milloin kuuntelu päättyy.</li>
 <li>Arvatkaa, kuka valitsi minkäkin biisin. Vastatkaa joko heti kunkin biisin jälkeen tai kierroksen lopussa.</li>
 <li>Omasta biisistä ei saa pisteitä. Jos peli pyytää arvaamaan myös oman biisin kohdalla, valitse kuka tahansa. Näin muut eivät huomaa, että biisi oli sinun.</li>
 <li>Oikeasta arvauksesta saa oletuksena yhden pisteen. Eniten pisteitä kerännyt voittaa.</li></ol>
 <small>Yhden laitteen peli tallentuu tähän selaimeen. Moninpelissä tiedot tallentuvat väliaikaisesti Supabaseen.</small>${btn('close','Selvä','primary')}`)
 if(a==='audio'){data.sound=!data.sound;tools();save();if($('#sound'))$('#sound').checked=data.sound;return}
 if(a==='home'){if(g?.phase==='final')g=data.game=null;conceal();return render('home')}
 if(a==='new'&&g&&!['final','players'].includes(g.phase))return pop('Aloitetaanko alusta?',`<p>Keskeneräinen peli poistuu.</p>${btn('restart','Aloita uusi peli','primary')}${btn('close','Peruuta','link')}`)
 if(a==='new'||a==='restart'){modal.close();return fresh()}
 if(a==='again')return fresh(structuredClone(g.players))
 if(a==='finish'){g=data.game=null;save();return render('home')}
 if(a==='resume')return render()
 if(['bank','past'].includes(a))return render(a)
 if(a.startsWith('del')){g.players.splice(i,1);return step('players')}
 if(a.startsWith('team')){g.players=structuredClone(data.teams[i]);return step('players')}
 if(a.startsWith('face'))return pop('Valitse hahmo',`<div class="animals">${animals.map((x,j)=>btn(`animal-${i}-${j}`,x,'avatar')).join('')}</div>`)
 if(a.startsWith('animal')){
  const p=+a.split('-')[1],other=g.players.find(t=>t.face===animals[i])
  if(other)other.face=g.players[p].face
  g.players[p].face=animals[i];modal.close();return step('players')
 }
 if(a.startsWith('remove')){data.custom.splice(i,1);data.open=0;save();return render('bank')}
 if(a.startsWith('edit'))return pop('Muokkaa tehtävää',`<form id="edit" data-i="${i}">${input('editText','Tehtävä',150,data.custom[i])}<button>Tallenna</button></form>`)
 if(a==='setup'||a==='players')return step(a)
 if(a==='start')return start()
 if(a==='reroll'){
  if(g.rounds&&g.deck.length<g.rounds-g.history.length)return toast('Loput tehtävät tarvitaan seuraaville kierroksille.')
  return draw()
 }
 if(a==='pick')return step('pass')
 if(a==='ready')return step(screen==='pass'?'choose':'guess')
 if(a==='copy'){const s=g.songs[g.idx];return copy(s.artist+' '+s.title)}
 if(a==='tick'){
  if(g.end){g.left=Math.max(0,Math.ceil((g.end-Date.now())/1000));g.end=0}
  else g.end=Date.now()+(g.left||g.listen)*1000
  save();return render()
 }
 if(a==='heard'){
  if(g.mode==='all'&&g.idx<g.songs.length-1){g.idx++;return step('listen')}
  g.turn=0;return step('passVote')
 }
 if(a==='lock'){
  if(g.votes[g.turn].some((v,k)=>(g.mode==='all'||k===g.idx)&&v===null))return toast('Valitse pelaaja jokaiseen kohtaan.')
  if(++g.turn<g.players.length)return step('passVote')
  if(g.mode==='each'&&g.idx<g.songs.length-1){g.idx++;return step('listen')}
  g.idx=0;return step('reveal')
 }
 if(a==='revealNext'){
  if(++g.idx<g.songs.length)return step('reveal')
  g.history.push({songs:g.songs,votes:g.votes,topic:g.topic})
  return step('board')
 }
 if(a==='next')return draw()
 if(a==='list')return copy(playlist())
 if(a==='end'){
  const {totals}=stats(g)
  const name=t=>g.players[t.p].name
  if(data.keepHistory)data.past.unshift({date:new Date().toLocaleDateString('fi'),winner:totals.filter(t=>t.points===totals[0].points).map(name).join(', '),text:totals.map(t=>name(t)+' · '+t.points+' p').join('\n')+'\n\n'+playlist()})
  data.past=data.past.slice(0,10)
  return step('final')
 }
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]')
 if(!b)return
 e.preventDefault()
 sound(340)
 action(b.dataset.a)
})
document.addEventListener('input',e=>{
 if(screen==='choose'){
  g.draft=[$('#songName').value,$('#artist').value];save()
 }
})
document.addEventListener('change',e=>{
 const el=e.target,id=el.id
 if(id==='keepHistory'){data.keepHistory=el.checked;save();return}
 if(el.dataset.v!==undefined){
  const k=+el.dataset.v,v=el.value===''?null:+el.value,row=g.votes[g.turn]
  if(v!==null&&g.mode==='all'&&row.includes(v)){
   const old=row.indexOf(v)
   row[old]=row[k]
   $(`[data-v="${old}"]`).value=row[old]??''
  }
  row[k]=v;save()
 }else if(screen==='setup'){
  if(id.startsWith('k'))g.chosen=Object.keys(packList()).filter((_,i)=>$('#k'+i).checked)
  else if(['motion','sound'].includes(id)){data[id]=el.checked;tools();document.body.classList.toggle('still',!data.motion)}
  else g[id]=el.type==='checkbox'?el.checked:id==='mode'?el.value:+el.value
  save()
 }else if(id.startsWith('topic-')){
  const [,i,j]=id.split('-'),t=Object.values({Omat:data.custom,...packs})[i][j]
  data.off=data.off.filter(x=>x!==t)
  if(!el.checked)data.off.push(t)
  save()
 }
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 const form=e.target,id=form.id,t=form.querySelector('input').value.trim()
 if(!t)return toast('Kirjoita ensin teksti.')
 if(id==='add'){
  if(g.players.length>=20)return toast('Enintään 20 pelaajaa.')
  if(g.players.some(p=>norm(p.name)===norm(t)))return toast('Nimi on jo käytössä.')
  g.players.push({name:t,face:animals.find(x=>!g.players.some(p=>p.face===x))})
  step('players');$('#name').focus()
 }else if(id==='song'){
  const artist=$('#artist').value.trim()
  if(!artist)return toast('Kirjoita myös artisti.')
  if(!g.duplicates&&g.songs.some(s=>norm(s.title)===norm(t)&&norm(s.artist)===norm(artist)))return toast('Biisi on jo valittu. Valitse toinen.')
  g.songs.push({p:g.turn,title:t,artist});g.draft=null
  if(++g.turn<g.players.length)return step('pass')
  g.songs=mix(g.songs)
  g.votes=g.players.map((_,p)=>g.songs.map(s=>s.p===p?p:null))
  step('listen')
 }else{
  const i=id==='edit'?+form.dataset.i:data.custom.length
  if([...Object.values(packs).flat(),...data.custom.filter((_,j)=>j!==i)].some(x=>norm(x)===norm(t)))return toast('Tehtävä on jo listalla.')
  data.custom[i]=t;data.open=0;save();modal.close();render('bank')
 }
})
window.addEventListener('pagehide',conceal)
function syncData(){
 try{if(localStorage.getItem(key)!==previous){location.reload();return true}}catch{}
}
window.addEventListener('storage',e=>{if(e.key===key)syncData()})
window.addEventListener('pageshow',e=>{if(e.persisted&&!syncData())render(g?.phase||'home')})
conceal()
render('home')
if(location.protocol==='https:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
