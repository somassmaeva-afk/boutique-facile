/* Boutique Facile · © 2026 MESMIN — Tous droits réservés. Hors ligne : l'application reste disponible sans internet. */
const V='bf-v31',CORE=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===location.origin&&/^\/(api|f)\//.test(u.pathname))return;
  if(r.mode==='navigate'){const app=u.pathname==='/'||u.pathname==='/index.html'||u.pathname==='/pro';e.respondWith(fetch(r).then(res=>{if(res.ok&&/text\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(V).then(c=>c.put(app?'/':u.pathname,cp))}return res}).catch(()=>caches.match(app?'/':u.pathname).then(m=>m||caches.match('/'))));return}
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})))}});
/* alertes envoyées par le serveur (nouvelle course du livreur) : affichées même application fermée */
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'Boutique Facile',body:e.data?e.data.text():''}}
  const url=typeof d.url==='string'&&d.url.startsWith('/')?d.url:'/';
  e.waitUntil(Promise.all([self.registration.showNotification(d.title||'Boutique Facile',{body:d.body||'',icon:url.startsWith('/livreur')?'/livreur-192.png':'/icon-192.png',badge:url.startsWith('/livreur')?'/livreur-192.png':'/icon-192.png',tag:d.tag||'bf',renotify:true,requireInteraction:url.startsWith('/livreur'),vibrate:[300,120,300,120,300],data:{url}}),
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>L.forEach(c=>c.postMessage({t:'push',d})))]))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const c=L.find(x=>new URL(x.url).pathname.startsWith(url.split('?')[0]));if(c&&'focus' in c)return c.focus();return self.clients.openWindow(url)}))});
