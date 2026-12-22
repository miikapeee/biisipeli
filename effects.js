let autoKey='',failedKey='',editing=false,lock=null,locking=false,audioCtx,fullPaint='',device=getLocal('device',{})
function onTV(){return room?.people?.find(p=>p.id===room.me)?.role==='display'}
function localOption(k){
 if(device[k]!==undefined)return device[k]
 const s=room?.settings||standard
 return k==='sound'&&onTV()?s.tvSound:s[k]
}
async function wake(){
 if(!navigator.wakeLock)return
 if(!watchId||!room?.settings||room.phase==='final'||document.hidden||!localOption('wake')){
  if(lock)await lock.release().catch(()=>{})
  lock=null;return
 }
 if(lock||locking)return
 locking=true
 try{
  lock=await navigator.wakeLock.request('screen')
  lock.addEventListener('release',()=>{lock=null})
 }catch{}finally{locking=false}
}
function tone(high){
 if(!audioCtx||!localOption('sound'))return
 try{
  const osc=audioCtx.createOscillator(),v=audioCtx.createGain()
  osc.connect(v);v.connect(audioCtx.destination)
  osc.frequency.value=high?740:490
  v.gain.value=(room?.settings?.volume??50)/700+.00001
  v.gain.exponentialRampToValueAtTime(.00001,audioCtx.currentTime+.4)
  osc.start();osc.stop(audioCtx.currentTime+.42)
 }catch{}
}
document.addEventListener('click',()=>{
 try{audioCtx??=new AudioContext();if(audioCtx.state==='suspended')audioCtx.resume()}catch{}
},{capture:true})
function deviceOptions(){
 modal.innerHTML='<h3>Tämä laite</h3>'+['sound','wake','motion'].map((k,i)=>check(k,['Äänimerkit','Pidä näyttö hereillä','Animaatiot'][i],localOption(k))).join('')+
 `<small>${navigator.wakeLock?'Virransäästö voi sallia näytön sammumisen.':'Selain ei tue näytön pitämistä hereillä.'}</small>`+primary('cancel','Valmis')
 modal.showModal()
}
document.getElementById('modal').addEventListener('change',e=>{
 if(e.target.form||!['sound','motion','wake'].includes(e.target.name))return
 device[e.target.name]=e.target.checked
 setLocal('device',device)
 document.body.classList.toggle('still',!localOption('motion'))
 wake()
 if(e.target.name==='sound')tone(true)
})
function clockPlan(r){
 const s=r.settings
 if(!s||r.paused||!r.started)return
 if(r.phase==='listen'){
  if(r.deadline)return [r.deadline,s.autoListen?'heard':null,'Kuunteluaikaa']
  return
 }
 if(r.phase==='draw'&&s.auto)return [r.started+1000*s.drawTime,'pick','Valinta alkaa']
 if(['pick','vote'].includes(r.phase)){
  const op=r.phase==='pick'?'listen':'show'
  if(r.ready&&s.auto&&(op==='show'||r.done>=3))return [r.ready+1000*s.delay,op,'Kaikki valmiina']
  if(r.deadline&&!r.ready)return [r.deadline,s.expire&&(op==='show'||r.done>=3)?op:null,'Aikaa jäljellä']
 }
 if(r.phase==='reveal'&&s.autoReveal)return [r.started+1000*s.revealTime,'next','Seuraavaksi']
 if(r.phase==='board'&&s.autoNext&&!complete())return [r.started+10000,'draw','Seuraava kierros']
}
function tick(){
 if(!room||!watchId)return
 const plan=clockPlan(room),el=$('#time')
 if(!plan||!el)return
 const [at,op,label]=plan,ms=at-Date.now()-offset
 const secs=Math.max(0,Math.ceil(ms/1000))
 const stopped=failedKey===room.room+'-'+room.seq+'-'+at
 const txt=stopped?'Jatka painikkeesta':secs?label+' · '+secs+' s':op?'Odotetaan seuraavaa vaihetta…':'Aika päättyi'
 if(el.textContent!==txt)el.textContent=txt
 if(!op||!room.host||ms>0||document.hidden||busy||modal.open)return
 const id=room.room+'-'+room.seq+'-'+at
 if(failedKey===id||autoKey===id)return
 autoKey=id
 request(op).finally(()=>{if(room?.room+'-'+room?.seq+'-'+at===id)failedKey=id;autoKey=''})
}
function effects(context,retain){
 document.body.classList.toggle('still',!localOption('motion'))
 document.body.classList.toggle('lightshow',onTV()&&room.settings.tvBg)
 wake()
 if(retain||fullPaint===context)return
 fullPaint=context
 tone(room.phase==='final')
 if(room.phase==='final'&&room.settings.confetti&&localOption('motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(let i=0;i<42;i++){
   const x=document.createElement('i');x.className='confetti'
   x.style.cssText=`left:${Math.random()*98}%;background:hsl(${i*47} 95% 70%);animation-delay:${Math.random()}s`
   stage.append(x)
  }
 }
}
function draftKey(){return [room.room,room.match,room.round,room.me].join('/')}
function rememberDraft(){
 const f=$('#song')
 if(!f)return
 try{sessionStorage.setItem(draftKey(),JSON.stringify([f.elements.title.value,f.elements.artist.value]))}catch{}
}
function restoreDraft(){
 const f=$('#song')
 if(!f)return
 try{
  const old=JSON.parse(sessionStorage.getItem(draftKey()))
  if(old){f.elements.title.value=old[0];f.elements.artist.value=old[1]}
 }catch{}
}
document.getElementById('stage').addEventListener('input',e=>{
 if(e.target.closest('#song'))rememberDraft()
 if(e.target.closest('#rules'))for(const b of stage.querySelectorAll('[data-action=preset]'))b.setAttribute('aria-pressed','false')
})
document.addEventListener('visibilitychange',wake)
