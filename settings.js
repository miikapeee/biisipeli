const standard={
 rounds:5, max:20, listen:30, pick:90, guess:20, mode:'each',
 auto:true, autoListen:false, autoReveal:true, autoNext:false, expire:false,
 drawTime:5, delay:3, revealTime:7, hide:true, edit:true, skip:true, duplicates:false,
 approve:true, reroll:true, keep:true, tie:true, hit:1, miss:0, bonus:false, solo:1,
 unknown:1, perfect:2, known:0, personal:true, showRank:true, awards:true, stats:true,
 fun:true, motion:true, confetti:true, tvScores:true, tvBg:true, tvSound:true,
 wake:true, sound:false, volume:50
}
const presets=[
 ['Pikapeli',{rounds:3,listen:15,pick:45,guess:10,revealTime:4,tie:false}],
 ['Normaali',{}],
 ['Bileilta',{rounds:10,listen:45,pick:0,guess:30,revealTime:10,bonus:true}]
]
function getLocal(k,fallback){
 try{return JSON.parse(localStorage.getItem('kb-'+k))??fallback}catch{return fallback}
}
function setLocal(k,obj){
 try{localStorage.setItem('kb-'+k,JSON.stringify(obj));return true}
 catch{return false}
}
const profiles=getLocal('profiles',[])
const group=(label,body)=>`<details><summary>${label}</summary>${body}</details>`
function rulesForm(s,mode='create',packsOn=[0]){
 const flag=(k,t)=>check(k,t,s[k])
 const val=(k,t,arr,zero)=>`<label class="row">${t}<select name="${k}">${arr.map(v=>`<option value="${v}" ${v===s[k]?'selected':''}>${v===0&&zero?zero:v}</option>`).join('')}</select></label>`
 const clocks=val('pick','Biisin valinta (s)',[0,30,45,60,90,120,180],'Ei ajastinta')+
 val('guess','Arvaaminen (s)',[0,10,15,20,30,45,60,90,120,180],'Ei ajastinta')
 const pacing=flag('auto','Siirry biisivalintaan ja jatka, kun kaikki ovat valmiita')+
 val('delay','Viive vastausten jälkeen (s)',[2,3,5,8])+flag('expire','Jatka ajan päätyttyä, vaikka kaikki eivät olisi vastanneet')+
 flag('autoListen','Jatka automaattisesti kuunteluajan päättyessä')+
 '<small>Kuunteluajastin käynnistetään aina käsin. Peli ei ohjaa musiikkisovellusta.</small>'+
 flag('autoReveal','Näytä vastaukset automaattisesti yksi kerrallaan')+
 val('revealTime','Paljastuksen kesto (s)',[4,5,7,10,15,20])+flag('autoNext','Aloita seuraava kierros 10 sekunnin kuluttua')
 const listen=val('listen','Kuunteluaika (s)',[0,15,30,45,60,90,120],'Ei ajastinta')
 if(mode==='pace')return panel(listen+clocks+pacing)+'<small>Muutokset koskevat peliä tästä eteenpäin. Käynnissä olevaa ajastinta ei nollata.</small>'
 const pts=[0,1,2,3,4,5]
 return panel(val('rounds','Kierroksia',[...Array.from({length:20},(_,i)=>i+1),0],'Rajaton')+listen)+
 group('Kategoriat',Object.keys(topics).map((k,i)=>check('pack'+i,esc(k)+' · '+topics[k].filter(t=>!currentExclusions(custom().off).includes(t)).length,packsOn.includes(i))).join('')+
 flag('reroll','Salli uusi arvonta')+flag('keep','Suosi uusia tehtäviä uusintapelissä'))+
 group('Pelin kulku',`<label class="row">Arvaukset<select name="mode"><option value="each">Biisi kerrallaan</option><option value="all" ${s.mode==='all'?'selected':''}>Kaikki lopuksi</option></select></label>`+
 clocks+flag('hide','Piilota oma biisi arvattaessa')+flag('edit','Salli biisin korjaaminen')+
 flag('skip','Salli biisin ohittaminen')+flag('duplicates','Salli sama biisi useasti'))+
 group('Automaattinen eteneminen',val('drawTime','Kategorian näyttöaika (s)',[3,5,8,10,15])+pacing)+
 group('Pisteet ja tasapelit',val('hit','Oikeasta arvauksesta pisteitä',[1,2,3,4,5])+val('miss','Väärästä vähennettävät pisteet',pts)+
 flag('bonus','Käytä bonuspisteitä')+'<small>Bonusarvot vaikuttavat vain, kun bonuspisteet ovat käytössä.</small>'+
 val('perfect','Kaikki oikein',pts)+val('solo','Ainoana oikein',pts)+val('unknown','Kukaan ei tunnistanut',pts)+val('known','Kaikki tunnistivat',pts)+
 flag('tie','Tarjoa ratkaisukierrosta')+flag('personal','Näytä oma tulos paljastuksessa')+flag('showRank','Näytä sijoituksen muutos')+flag('awards','Jaa erikoispalkinnot')+flag('stats','Näytä, kuka tuntee kenet'))+
 group('Näyttö ja äänet',flag('motion','Animaatiot')+flag('fun','Jännitystauko ennen paljastusta')+flag('confetti','Konfettisade voittajille')+flag('tvScores','Pisteet yhteisellä näytöllä')+flag('tvBg','Liikkuva tausta yhteisellä näytöllä')+flag('tvSound','Äänet yhteisellä näytöllä')+flag('sound','Äänet pelaajilla')+val('volume','Äänenvoimakkuus (%)',[0,10,25,50,75,100])+flag('wake','Pidä näyttö hereillä')+'<small>Jokainen voi vaihtaa oman laitteensa ääni- ja näyttöasetuksia.</small>')+
 group('Pelihuone',val('max','Enimmäispelaajamäärä',Array.from({length:18},(_,i)=>i+3))+flag('approve','Hyväksy liittyjät erikseen'))
}
function readRules(f,pace=false){
 const v=Object.fromEntries(new FormData(f)),settings={}
 for(const [k,d] of Object.entries(standard)){
  if(pace&&!f.elements.namedItem(k))continue
  settings[k]=typeof d==='boolean'?!!v[k]:typeof d==='number'?Number(v[k]):v[k]
 }
 const packsOn=Object.keys(topics).map((_,i)=>i).filter(i=>v['pack'+i])
 const deck=packsOn.flatMap(i=>Object.values(topics)[i]).filter(t=>!currentExclusions(custom().off).includes(t))
 return {settings,deck,packsOn}
}
function presetButtons(){
 return `<div class="presets">${presets.map(([label,opts],i)=>btn('preset',`${label}<small>${opts.rounds||5} kierrosta</small>`,'',i)).join('')}</div>
 ${profiles.length?group('Tallennetut asetukset',profiles.map((p,i)=>controls(btn('loadProfile',esc(p.name),'',i),btn('removeProfile','Poista','',i))).join('')):''}`
}
function applyRules(settings=standard,selected=[0],index=1){
 const go=$('#create button[type=submit]')
 $('#rules').innerHTML=rulesForm(settings,'create',selected)
 if(go)$('#rules .panel').after(go)
 for(const el of stage.querySelectorAll('[data-action=preset]'))el.setAttribute('aria-pressed',String(+el.dataset.id===index))
}
function saveProfile(){
 const name=$('#profileName').value.trim()
 if(!name)return tell('Anna asetuksille nimi.')
 const {settings,packsOn}=readRules($('#create'))
 const idx=profiles.findIndex(p=>p.name===name)
 if(idx>=0)profiles.splice(idx,1)
 profiles.unshift({name,settings,packsOn});profiles.splice(12)
 const ok=setLocal('profiles',profiles)
 $('#presets').innerHTML=presetButtons()
 tell(ok?'Asetukset tallennettiin tälle laitteelle.':'Tallennus ei onnistunut tällä laitteella.')
}
