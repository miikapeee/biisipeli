'use strict'
const get=id=>document.getElementById(id)
const storageKey='biisipeli.v1'
const notice=get('notice'),keep=get('remember'),dialog=get('confirm')
const message='Selain esti tallennustilan käytön. Tarkista selaimen sivustoasetukset.'
function read(){
 return JSON.parse(localStorage.getItem(storageKey))||{custom:[],off:[],teams:[],past:[],sound:true,motion:true}
}
function update(){
 try{
  const data=read()
  keep.checked=!!data.keepHistory
  const n=data.past.length,t=data.teams.length
  get('stats').textContent='Tallennettuja pelejä '+n+' · Porukoita '+t
  get('history').disabled=!n&&!t&&data.game?.phase!=='final'
 }catch{
  keep.disabled=get('history').disabled=true
  notice.textContent=message
 }
}
keep.onchange=()=>{
 try{
  const data=read()
  data.keepHistory=keep.checked
  localStorage.setItem(storageKey,JSON.stringify(data))
  notice.textContent=keep.checked?'Tallennus on käytössä.':'Tallennus on pois päältä. Voit poistaa aiemmat tiedot erikseen.'
 }catch{keep.checked=!keep.checked;notice.textContent=message}
}
function confirmRemoval(all){
 get('question').textContent=all?'Poistetaanko kaikki paikalliset pelitiedot?':'Poistetaanko historia ja porukat?'
 get('warning').textContent=all?
  'Menetät myös asetukset, omat kategoriat, keskeneräisen pelin ja pääsyn moninpeliin. Tämä ei sulje huonetta. Jos olet isäntä, sulje huone ensin pelissä. Poistoa ei voi perua.':
  'Tulokset ja viimeisimmät porukat poistuvat tästä selaimesta. Keskeneräinen peli ja asetukset säilyvät. Poistoa ei voi perua.'
 get('remove').onclick=()=>{
  dialog.close()
  try{
   if(all)clearGameStorage()
   else{
    const data=read()
    data.past=[];data.teams=[]
    if(data.game?.phase==='final')data.game=null
    localStorage.setItem(storageKey,JSON.stringify(data))
   }
   notice.textContent=all?'Paikalliset pelitiedot on poistettu.':'Historia ja porukat on poistettu.'
  }catch{notice.textContent=message}
  update()
 }
 dialog.showModal()
}
get('history').onclick=()=>confirmRemoval(false)
get('all').onclick=()=>confirmRemoval(true)
get('cancel').onclick=()=>dialog.close()
window.addEventListener('storage',update)
window.addEventListener('pageshow',update)
update()
