const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),assert=require('assert/strict')
const live=process.argv.includes('live'),pages=process.argv.includes('pages'),all=process.argv.includes('all')
;(async()=>{
 const send=live?null:await require('./db.cjs')()
 const server=http.createServer((req,res)=>{
 let f=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html'
 if(!/^[a-zA-Z0-9._/-]+$/.test(f)||f.includes('..')||!fs.existsSync(f)){res.writeHead(404);res.end();return}
 res.setHeader('content-type',({'js':'application/javascript','css':'text/css','html':'text/html','svg':'image/svg+xml'})[f.split('.').pop()]||'text/plain')
 res.end(fs.readFileSync(f))
 }).listen(0,'127.0.0.1')
 const browser=await chromium.launch({channel:'chrome'})
 let group=[],errs=[]
 try{
 const site=pages?'https://miikapeee.github.io/biisipeli/':'http://127.0.0.1:'+server.address().port+'/'
 for(const width of [390,375,360,1380]){
 const page=await browser.newPage({viewport:{width,height:860},reducedMotion:'reduce'})
 group.push(page)
 page.on('pageerror',e=>{console.error(e.message);errs.push(e.message)})
 page.setDefaultTimeout(15000)
 if(!live){
 const uid=crypto.randomUUID()
 await page.route('**/vendor/supabase.js',route=>route.fulfill({contentType:'application/javascript',body:`var supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:true}})},rpc:(op,p)=>({abortSignal:async()=>window.call(p)}),channel:()=>({on:()=>({subscribe:()=>true})})})}`}))
 await page.exposeFunction('call',async({op,args})=>{try{return {data:await send(uid,op,args)}}catch(e){console.error(e.message);return {error:{message:e.message}}}})
 }
 }
 const [h,a,b,d]=group
 const wait=async p=>{await p.waitForFunction(()=>!busy);await p.waitForTimeout(150);await p.waitForFunction(()=>!busy)}
 const sync=async p=>{await wait(p);await p.evaluate(()=>refresh());await wait(p)}
 const click=async(p,x)=>{await p.locator('[data-action='+x+']').first().click();await wait(p)}
 const submit=async p=>{await p.click('button[type=submit]');await wait(p)}
 const snap=async(p,n)=>{assert(await p.evaluate(()=>innerWidth>=document.documentElement.scrollWidth),'overflow '+n)}
 await h.goto(site+'moninpeli.html?multi')
 await h.fill('input[name=name]','Aino')
 await h.selectOption('[name=rounds]','1')
 if(all)await h.selectOption('[name=mode]','all')
 await submit(h)
 await h.waitForSelector('.pin')
 const url=await h.evaluate(()=>invite())
 console.log('Lobby created')
 await snap(h,'lobby')
 for(let [i,p] of [a,b,d].entries()){
 await p.goto(i===2?url.replace('?join','?display'):i===1?site+'moninpeli.html?join':url)
 if(i===1)await p.fill('#code',new URL(url).searchParams.get('join'))
 if(i!==2)await p.fill('input[name=name]',i===0?'Lassi':'Anni')
 await submit(p)
 if(!live)await sync(h)
 if(live){
  await p.waitForFunction(()=>room?.phase==='pending')
  assert.deepEqual(await p.evaluate(()=>Object.keys(room).sort()),['phase','room'])
 }
 await click(h,'approve')
 await sync(p)
 }
 console.log('Approved')
 await snap(d,'display')
 await click(h,'draw');await click(h,'pick')
 for(let [i,p] of [h,a,b].entries()){
 await sync(p)
 await p.fill('[name=title]','Testi '+i)
 await p.fill('[name=artist]','Artisti')
 await submit(p)
 }
 await sync(h)
 if(live){
  assert.equal(await h.evaluate(()=>JSON.stringify(room).includes('Testi 1')),false)
  assert.equal(await d.evaluate(()=>room.playing),false)
 }
 await click(h,'listen')
 await a.reload();await a.waitForSelector('.record')
 await click(h,'timer');await click(h,'pause');await click(h,'pause')
 for(let k=1;k<=3;k++){
 await click(h,'heard')
 if(all&&k<3)continue
 for(let p of [h,a,b]){
 await sync(p)
 await snap(p,'vote'+group.indexOf(p))
 if(all){
 for(let el of await p.locator('select.vote').all()){
 const pid=await el.evaluate(el=>room.people[+room.tracks[+el.name-1].title.at(-1)].id)
 await el.selectOption(pid)
 }
 }else if(await p.locator('.choose').count()){
 const id=await p.evaluate(()=>room.people[+room.title.at(-1)].id)
 await p.click('[data-id="'+id+'"][data-action=select]')
 }
 await submit(p)
 }
 await sync(h);await click(h,'show')
 }
 for(let k=1;k<=3;k++)await click(h,'next')
 await click(h,'end')
 await sync(d)
 await snap(d,'board')
 assert.deepEqual(await d.evaluate(()=>room.people.filter(x=>x.role==='player').map(x=>x.points)),[2,2,2])
 assert.deepEqual(errs,[])
 await click(h,'askClose');await click(h,'close')
 console.log('Passed',live,all)
 }catch(e){console.log(e.message);for(let p of group)console.log('Vaihe',await p.evaluate(()=>document.querySelector('h2')?.textContent).catch(()=>'-'));process.exitCode=1}
 finally{await browser.close();server.close()}
})()

