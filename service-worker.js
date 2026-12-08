const C='profi-v5';
const F=['./','index.html','style.css','script.js','manifest.json','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png'];
self.addEventListener('install',e=>{
 e.waitUntil(caches.open(C).then(c=>c.addAll(F)));
 self.skipWaiting();
});
self.addEventListener('activate',e=>{
 e.waitUntil(Promise.all([
  caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))),
  self.clients.claim()
 ]));
});
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return;
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{
  if(res.ok&&new URL(e.request.url).origin===self.location.origin){
   const copy=res.clone();
   caches.open(C).then(c=>c.put(e.request,copy));
  }
  return res;
 }).catch(()=>caches.match('./index.html'))));
});
