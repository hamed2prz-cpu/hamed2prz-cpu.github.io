const C='afsane-test-1';
const K=['pahlavan','arash','simorgh','div','zahhak','pari','rakhsh','atash','rostam','azhdaha','kaveh','sohrab','esfandiar','gordafarid','zal','akvan','jamshid','gorg','shir','jadu','fil','manjaniq','homa'];
const A=['./','index.html','manifest.webmanifest','icon-192.png','fonts/Lalezar.ttf','img/arena.webp','img/menu.webp',...K.map(k=>'img/'+k+'.webp'),...['bg','coin','league','battle','online','modes','stages','legends','missions','chest','power','achievements','help','settings'].map(k=>'img/hk/'+k+'.webp'),'img/hk/orn.svg'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request)))});
