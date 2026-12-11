/* Boutique Facile · © 2026 MESMIN — Tous droits réservés. Hors ligne : l'application reste disponible sans internet. */
const V='bf-v28',CORE=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===location.origin&&/^\/(api|f)\//.test(u.pathname))return;
  if(r.mode==='navigate'){const app=u.pathname==='/'||u.pathname==='/index.html';e.respondWith(fetch(r).then(res=>{if(res.ok&&/text\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(V).then(c=>c.put(app?'/':u.pathname,cp))}return res}).catch(()=>caches.match(app?'/':u.pathname).then(m=>m||caches.match('/'))));return}
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})))}});
