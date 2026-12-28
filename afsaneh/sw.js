const C='afsane-v1';
const A=['./','index.html','manifest.webmanifest','icon-192.png','img/arena.webp','img/menu.webp',...['pahlavan','arash','simorgh','div','zahhak','pari','rakhsh','atash','rostam','azhdaha'].map(k=>'img/'+k+'.webp')];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request)))});
