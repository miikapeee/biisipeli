const cache='biisipeli-v4'
const files=['./','./index.html','./style.css','./app.js','./config.js','./storage.js','./privacy.js','./tietosuoja.html','./game.js','./topics.js','./manifest.webmanifest','./icon.svg','./cover.svg','./icon-192.png','./icon-512.png']
self.addEventListener('install',event=>event.waitUntil(caches.open(cache)
 .then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'}))))
 .then(()=>self.skipWaiting())))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('biisipeli-v')&&k!==cache).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
 if(event.request.method==='GET'&&files.some(f=>new URL(f,self.location).href===event.request.url))
 event.respondWith(caches.open(cache).then(c=>c.match(event.request)).then(r=>r||fetch(event.request)))
})
