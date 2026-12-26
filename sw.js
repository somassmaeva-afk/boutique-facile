/* Boutique Facile · © 2026 MESMIN — Tous droits réservés. Hors ligne : l'application reste disponible sans internet. */
const V='bf-v109',CORE=['/','/manifest.webmanifest','/icon-192.png?v=2','/icon-512.png?v=2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(CORE)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin===location.origin&&/^\/(api|f|s)\//.test(u.pathname))return;
  /* pages : la version en ligne si elle arrive vite ; sinon (réseau lent) la copie enregistrée s'ouvre tout de suite,
     et la nouvelle version, téléchargée en arrière-plan, servira à la prochaine ouverture */
  if(r.mode==='navigate'){const app=u.pathname==='/'||u.pathname==='/index.html'||u.pathname==='/pro',key=app?'/':u.pathname,direct=u.pathname==='/reunion';/* une réunion a besoin d'internet : jamais une ancienne page, même si le réseau est lent */
    const net=fetch(r).then(res=>{if(res.ok&&/text\/html/.test(res.headers.get('content-type')||'')){const cp=res.clone();caches.open(V).then(c=>c.put(key,cp))}return res});
    e.waitUntil(net.then(()=>{},()=>{}));
    /* réseau lent : l'ancienne copie a été montrée ; quand la nouvelle arrive, la page propose de se mettre à jour */
    let old='';const ver=x=>x.headers.get('etag')||x.headers.get('last-modified')||'';
    e.waitUntil(net.then(async res=>{if(!res.ok||!old||!ver(res)||ver(res)===old)return;const c=await self.clients.get(e.resultingClientId);if(c)c.postMessage({t:'new'})}).catch(()=>{}));
    e.respondWith(caches.match(key).then(m=>{if(direct)return net.catch(()=>m||caches.match('/'));if(!m)return net.catch(()=>caches.match('/'));
      return Promise.race([net.then(res=>res.ok?res:m,()=>m),new Promise(ok=>setTimeout(()=>{old=ver(m);ok(m)},2500))])}));return}
  if(u.origin===location.origin||/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)){e.respondWith(caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}return res})))}});
/* alertes envoyées par le serveur : affichées même application fermée, avec le son et la vibration du téléphone
   shop : boutique (nouvelle commande, rappel, retard) · cour : livreur (nouvelle course) · cli : client (sa commande avance) */
const VIB={msg:[180,80,180],call:[900,400,900,400,900,400,900,400,900,400,900,400,900],shop:[600,150,600,150,600,150,1000],cour:[400,120,400,120,400,120,800],cli:[300,120,300]};
/* appel : la notification sonne de nouveau toutes les 4 secondes, comme un téléphone, jusqu'à la réponse, au refus ou à la fin de l'appel */
const RING=new Set(),callSt=(id,o)=>fetch('/api/ops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'ms_cst',id,...o})}).then(r=>r.ok?r.json():{});
/* demande de course : même principe, jusqu'à la réponse du conducteur ou la fin des 45 secondes */
const ofSt=d=>fetch('/api/ops',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({a:'r_ost',id:d.of,rk:d.rk})}).then(r=>r.ok?r.json():{});
async function ring(d,show){const rg=d.call||d.of+d.rk;if(RING.has(rg))return;RING.add(rg);const tag=d.tag||'bf',t0=Date.now(),mine=()=>self.registration.getNotifications({tag}).then(L=>L.filter(n=>n.data&&n.data.rg===rg));
  try{while(Date.now()-t0<(d.ttl||45)*1000){await new Promise(r=>setTimeout(r,4000));const j=await(d.call?callSt(d.call):ofSt(d)).catch(()=>({}));const L=await mine();if(!L.length)return;/* touchée ou écartée */
      if(j.st&&j.st!=='ring'){L.forEach(n=>n.close());return}
      /* application ouverte devant la personne : c'est elle qui sonne */
      const W=await self.clients.matchAll({type:'window',includeUncontrolled:true});if(!W.some(c=>c.visibilityState==='visible'))await show()}
    (await mine()).forEach(n=>n.close())}finally{RING.delete(rg)}}
self.addEventListener('notificationclose',e=>{const d=e.notification.data||{};if(d.call)e.waitUntil(callSt(d.call,{rk:d.rk,q:1}).catch(()=>{}))});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={title:'Cauriva',body:e.data?e.data.text():''}}
  const url=typeof d.url==='string'&&d.url.startsWith('/')?d.url:'/',k=d.kind||(url.startsWith('/livreur')?'cour':'shop'),ic=url.startsWith('/livreur')?'/livreur-192.png?v=2':url.startsWith('/marche')?'/marche-192.png?v=2':url.startsWith('/reunion')?'/reunion-192.png':'/icon-192.png?v=2';
  const show=()=>self.registration.showNotification(d.title||'Cauriva',{body:d.body||'',icon:ic,badge:ic,tag:d.tag||'bf',renotify:true,silent:false,requireInteraction:k!=='cli'&&k!=='msg',vibrate:VIB[k]||VIB.shop,timestamp:Date.now(),data:{url,rg:k==='call'?d.call:d.of?d.of+d.rk:'',call:k==='call'?d.call:'',rk:d.rk||''},actions:k==='call'?[{action:'yes',title:'Répondre'},{action:'no',title:'Refuser'}]:[]});
  e.waitUntil(Promise.all([show().then(()=>k==='call'&&d.call||k==='cour'&&d.of&&d.rk?ring(d,show):0),
    self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>L.forEach(c=>c.postMessage({t:'push',d})))]))});
/* à quelle application appartient une adresse : Livreur, Marché ou Pro (la racine) */
const appOf=p=>p.startsWith('/reunion')?'r':p.startsWith('/livreur')?'l':p.startsWith('/marche')?'m':'p';
self.addEventListener('notificationclick',e=>{e.notification.close();const nd=e.notification.data||{};if(e.action==='no'&&nd.call){e.waitUntil(callSt(nd.call,{rk:nd.rk,no:1}).catch(()=>{}));return}
  const url=(e.notification.data&&e.notification.data.url)||'/',app=appOf(url.split(/[?#]/)[0]);
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{const c=L.find(x=>appOf(new URL(x.url).pathname)===app);
    if(c&&'focus' in c){c.postMessage({t:'open',url});return c.focus()}return self.clients.openWindow(url)}))});
