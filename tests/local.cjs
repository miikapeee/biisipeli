const {chromium}=require('playwright'),assert=require('node:assert/strict')
const dir='./'
;(async()=>{
 const live=process.argv[2]
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 for(const [width,mode] of [[390,'all'],[1330,'each']]){
 const p=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'})
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 p.setDefaultTimeout(2500)
 const click=async a=>{await p.click('[data-a='+a+']');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+a)}
 try{
 await p.goto(live||require('url').pathToFileURL(require('path').resolve(dir+'index.html')).href)
 if(live){
  await p.waitForSelector('[data-a=new]',{timeout:10000})
  await p.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject('sw timeout'),12000))]))
  await p.context().setOffline(true)
  await p.reload()
  await p.waitForSelector('[data-a=new]')
  console.log('Offline OK',width)
  await p.context().setOffline(false)
 }
 assert.equal(await p.evaluate(()=>localStorage.getItem('biisipeli.v1')),null)
 await click('bank');await p.fill('#topic','Oma tehtävä');await p.press('#topic','Enter');await click('home')
 await click('new')
 assert.equal(await p.isChecked('#keepHistory'),false)
 const remember=width>400
 if(remember)await p.check('#keepHistory')
 for(let n of ['Aino','Ville','Leo']){await p.fill('#name',n);await p.press('#name','Enter')}
 await click('setup');await p.selectOption('#rounds','1');await p.selectOption('#mode',mode)
 await click('start');await click('pick')
 for(let i=0;i<3;i++){
 await click('ready');await p.fill('#songName','Song '+i);await p.fill('#artist','Artist')
 if(i===1){await p.reload();await click('resume');assert(!((await p.innerText('body')).includes('Song')));await click('ready');assert.equal(await p.inputValue('#songName'),'Song 1')}
 await p.click('#song button')
 }
 for(let k=0;k<3;k++){
 await click('tick');await click('heard')
 if(mode==='all'&&k<2)continue
 for(let i=0;i<3;i++){
 await click('ready')
 for(let el of await p.locator('[data-v]:enabled').all()){
 const owner=await el.evaluate(el=>g.songs[+el.dataset.v].p)
 await el.selectOption(String(owner))
 }
 await click('lock')
 }
 }
 for(let i=0;i<3;i++)await click('revealNext')
 assert.equal(await p.locator('.row').count(),3)
 assert.match(await p.innerText('main'),/2 p/)
 await click('end');await click('finish')
 if(remember)await click('past')
 const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('biisipeli.v1')))
 assert.equal((await stored()).game,null)
 assert.equal((await stored()).past.length,Number(remember))
 assert.equal((await stored()).teams.length,Number(remember))
 await p.evaluate(()=>{
  localStorage.setItem('different-site','untouched')
  localStorage.setItem('kb-profiles','[]')
  localStorage.setItem('sb-some-other-app-auth-token','other')
  sessionStorage.setItem('different-site','untouched')
  sessionStorage.setItem('saved/'+crypto.randomUUID()+'/1/2/'+crypto.randomUUID(),'draft')
 })
 await p.click('a.privacy-link')
 await p.waitForSelector('#remember')
 assert.equal(await p.isChecked('#remember'),remember)
 assert.equal(await p.isEnabled('#history'),remember)
 while(await p.locator('details:not([open])').count())await p.locator('details:not([open]) summary').first().click()
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'privacy overflow')
 if(remember){
  await p.click('#history');await p.click('#cancel')
  assert.equal((await stored()).past.length,1)
  await p.click('#history');await p.click('#remove')
  assert.equal((await stored()).past.length,0)
  assert.equal((await stored()).teams.length,0)
  assert.equal((await stored()).custom.length,1)
 }
 await p.click('#all');await p.click('#remove')
 assert.equal(await stored(),null)
 assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).sort()),['different-site','sb-some-other-app-auth-token'])
 assert.deepEqual(await p.evaluate(()=>Object.keys(sessionStorage)),['different-site'])
 await p.goBack()
 await p.waitForSelector('[data-a=new]')
 assert.equal(await stored(),null)
 assert.deepEqual(errors,[])
 console.log('OK',width,mode)
 }catch(e){console.error((await p.innerText('body')).slice(0,350));throw e}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
