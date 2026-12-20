/* Boutique Facile · distance par la route (Google Maps, Routes API) · © 2026 MESMIN — Tous droits réservés
   Éteint par défaut : Super admin › Revenus › Tarif de livraison › « Vrai trajet par la route ».
   Allumé, et avec la clé GOOGLE_MAPS_API_KEY dans Vercel, le Marché demande à Google la distance du trajet en voiture entre la boutique
   et le client. Sans réponse rapide, sans clé, ou au-delà du plafond mensuel choisi, on garde le calcul habituel :
   ligne droite × « détours de la route ». Chaque trajet est gardé 7 jours, pour ne pas payer deux fois le même calcul. */
const L=require('./_lib.js');
const key=()=>String(process.env.GOOGLE_MAPS_API_KEY||'').trim();
const cfg=()=>({on:false,max:9000,...(((L.moneyNow()||{}).lv||{}).g||{})});
const on=()=>!!(cfg().on&&key());
const mon=()=>new Date().toISOString().slice(0,7);
async function used(){return+(await L.kv1('GET','bf:rkm:n:'+mon()).catch(()=>0))||0}
/* a, b : {lat,lng} ; straight : distance en ligne droite (km), pour écarter une réponse absurde */
async function roadKm(a,b,straight){if(!on()||!a||!b)return null;
  const ck='bf:rkm:'+[a.lat,a.lng,b.lat,b.lng].map(x=>(+x).toFixed(4)).join(',');
  try{const c=await L.kv1('GET',ck);if(c!=null&&+c>0)return+c}catch(e){}
  const C=cfg(),nk='bf:rkm:n:'+mon();let n=0;try{n=+(await L.kv1('INCR',nk))||0;if(n===1)await L.kv1('EXPIRE',nk,40*86400)}catch(e){return null}
  if(C.max>0&&n>C.max)return null;
  const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),2500);
  try{const ll=p=>({location:{latLng:{latitude:+p.lat,longitude:+p.lng}}});
    const r=await fetch('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',signal:ac.signal,
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':key(),'X-Goog-FieldMask':'routes.distanceMeters'},
      body:JSON.stringify({origin:ll(a),destination:ll(b),travelMode:'DRIVE',routingPreference:'TRAFFIC_UNAWARE'})});
    if(!r.ok)return null;const j=await r.json().catch(()=>null),m=j&&Array.isArray(j.routes)&&j.routes[0]?+j.routes[0].distanceMeters:0;
    if(!(m>0))return null;const km=Math.round(m/100)/10;
    if(straight!=null&&(km<straight*0.9||km>straight*4+3))return null;
    await L.kv1('SET',ck,String(km),'EX',7*86400).catch(()=>{});return km}
  catch(e){return null}finally{clearTimeout(tm)}}
module.exports={roadKm,on,key,cfg,used};
