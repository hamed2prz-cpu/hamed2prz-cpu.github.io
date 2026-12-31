const C='velora-theme2-v70',CORE=['./','index.html','manifest.webmanifest','icon-192.png','apple-touch-icon.png','vaz.woff2','pop400.woff2','pop700.woff2'],LAZY=['icon-512.png','icon-maskable-512.png','sfx/tap.mp3','sfx/done.mp3','sfx/end.mp3','sfx/toggle.mp3','sfx/del.mp3','sfx/back.mp3','sfx/err.mp3','sfx/notif.mp3','sfx/nowruz.mp3'];
/* v57: cache-first (stale-while-revalidate) so the app opens instantly on slow networks; only core files block install */
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'}))).then(()=>{c.addAll(LAZY).catch(()=>{})})).then(()=>self.skipWaiting()))});
/* activation deletes ONLY our own older caches (same prefix); other apps on this origin are never touched */
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C&&x.startsWith(C.replace(/\d+$/,''))).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url);if(u.origin!==location.origin)return;
const nav=q.mode==='navigate',key=nav?'index.html':q;
e.respondWith(caches.open(C).then(c=>c.match(key,{ignoreSearch:nav}).then(hit=>{
const net=fetch(q).then(r=>{if(r&&r.ok&&r.type==='basic')c.put(key,r.clone());return r});
if(hit){e.waitUntil(net.catch(()=>{}));return hit}
/* (RC4) self-heal: a sibling app on this shared origin may have evicted our cache; refill it on the next online open */
if(nav)e.waitUntil(net.then(()=>c.addAll(CORE).then(()=>c.addAll(LAZY).catch(()=>{}))).catch(()=>{}));
return net.catch(()=>nav?c.match('index.html'):Response.error())})))});
self.addEventListener('notificationclick',e=>{e.notification.close();const R={w:'dash',x:'finance',h:'cal',e:'cal',t:'tasks',g:'dash',m:'closeday',p:'finance',b:'dash',r:'treport',q:'targets',a:'ai',o:'goals',f:'finance',k:'stats',n:'mreport'},g=R[(e.notification.tag||'')[0]]||'';e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>{if(l.length){l[0].postMessage({go:g});return l[0].focus()}return clients.openWindow('./'+(g?'?go='+g:''))}))});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){d={title:'VELORA',body:e.data?e.data.text():''}}e.waitUntil(self.registration.showNotification(d.title||'VELORA',{body:d.body||'',tag:d.tag,icon:'icon-192.png',badge:'icon-192.png',dir:'rtl',lang:'fa'}))});
