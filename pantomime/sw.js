/* Pantomime service worker — v12. Precaches every file the game needs so it works fully offline after the first visit. */
const CACHE='pantomime-v12';
const ASSETS=["./", "./cat-abstract.webp", "./cat-action.webp", "./cat-animal.webp", "./cat-bday.webp", "./cat-city.webp", "./cat-country.webp", "./cat-custom.webp", "./cat-emotion.webp", "./cat-english.webp", "./cat-food.webp", "./cat-funny.webp", "./cat-hero.webp", "./cat-holiday.webp", "./cat-home.webp", "./cat-job.webp", "./cat-movie.webp", "./cat-music.webp", "./cat-nature.webp", "./cat-nowruz.webp", "./cat-object.webp", "./cat-place.webp", "./cat-proverb.webp", "./cat-sport.webp", "./cat-vehicle.webp", "./cat-yalda.webp", "./fonts/Geist-Medium.woff2", "./fonts/Geist-Regular.woff2", "./fonts/Geist-SemiBold.woff2", "./fonts/Vazirmatn-Black.woff2", "./fonts/Vazirmatn-ExtraBold.woff2", "./fonts/Vazirmatn-Regular.woff2", "./fonts/Vazirmatn-SemiBold.woff2", "./hark-hero.css", "./hark.css", "./hark.js", "./icons/icon-180.png", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./index.html", "./logo.webp", "./manifest.webmanifest", "./mascot.webp", "./mode-speed.webp", "./mode-turn.webp", "./team-cheetah.webp", "./team-dolphin.webp", "./team-eagle.webp", "./team-lion.webp"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('pantomime-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET')return;
  const url=new URL(req.url); if(url.origin!==location.origin)return;
  if(req.mode==='navigate'){
    e.respondWith(fetch(req).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put('./index.html',cp));}return res;}).catch(()=>caches.match('./index.html',{ignoreSearch:true})));return;
  }
  e.respondWith(caches.match(req,{ignoreSearch:true}).then(hit=>{
    const net=fetch(req).then(res=>{if(res&&res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(req,cp));}return res;}).catch(()=>hit);
    return hit||net;
  }));
});
