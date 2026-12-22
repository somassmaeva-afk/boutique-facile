/* Boutique Facile · © 2026 MESMIN — Tous droits réservés. Hors ligne : l'application reste disponible sans internet. */
const V='bf-v64',CORE=['/','/manifest.webmanifest','/icon-192.png','/icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===location.origin&&/^\/(api|f|s)\//.test(u.pathname))return;
  /* pages : la version en ligne si elle arrive vite ; sinon (réseau lent) la copie enregistrée s'ouvre tout de suite,
     et la nouvelle version, téléchargée en arrière-plan, servira à la prochaine ouverture */
  if(r.mode==='navigate'){const app=u.pathname==='/'||u.pathname==='/index.html'||u.pathname==='/pro',key=app?'/':u.pathname;
    const net=fetch(r).then(res=>{if(res.ok&&/text\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(V).then(c=>c.put(key,cp))}return res});
    e.waitUntil(net.then(()=>{},()=>{}));
    e.respondWith(caches.match(key).then(m=>{if(!m)return net.catch(()=>caches.match('/'));
      return Promise.race([net.then(res=>res.ok?res:m,()=>m),new Promise(ok=>setTimeout(()=>ok(m),2500))])}));return}
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})))}});
/* alertes envoyées par le serveur : affichées même application fermée, avec le son et la vibration du téléphone
   shop : boutique (nouvelle commande, rappel, retard) · cour : livreur (nouvelle course) · cli : client (sa commande avance) */
const VIB={msg:[180,80,180],call:[900,400,900,400,900,400,900,400,900,400,900,400,900],shop:[600,150,600,150,600,150,1000],cour:[400,120,400,120,400,120,800],cli:[300,120,300]};
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'Boutique Facile',body:e.data?e.data.text():''}}
  const url=typeof d.url==='string'&&d.url.startsWith('/')?d.url:'/',k=d.kind||(url.startsWith('/livreur')?'cour':'shop'),ic=url.startsWith('/livreur')?'/livreur-192.png':url.startsWith('/marche')?'/marche-192.png':'/icon-192.png';
  e.waitUntil(Promise.all([self.registration.showNotification(d.title||'Boutique Facile',{body:d.body||'',icon:ic,badge:ic,tag:d.tag||'bf',renotify:true,silent:false,requireInteraction:k!=='cli'&&k!=='msg',vibrate:VIB[k]||VIB.shop,timestamp:Date.now(),data:{url}}),
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>L.forEach(c=>c.postMessage({t:'push',d})))]))});
/* à quelle application appartient une adresse : Livreur, Marché ou Pro (la racine) */
const appOf=p=>p.startsWith('/livreur')?'l':p.startsWith('/marche')?'m':'p';
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/',app=appOf(url.split(/[?#]/)[0]);
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const c=L.find(x=>appOf(new URL(x.url).pathname)===app);
    if(c&&'focus' in c){c.postMessage({t:'open',url});return c.focus()}return self.clients.openWindow(url)}))});
