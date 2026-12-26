/* Cauriva Go · protection contre le vol : lecture des boîtiers GPS et décision d'alerter · © 2026 MESMIN — Tous droits réservés
   Aucune base de données ici : seulement des calculs, vérifiés par outils/tests/flotte-garde.test.js.
   Un message de boîtier devient toujours {imei, t, lat, lng, spd (km/h), pwr (branché ?), bat (%), ign, jam, tow}. Une valeur inconnue reste absente : elle ne déclenche rien.
   « halt » décide si le démarrage peut être bloqué : jamais quand le véhicule roule, ni quand on n'en est pas sûr. */
const TZ=36e5,hm=t=>new Date(t+TZ).toISOString().slice(11,16);
const num=x=>{if(x===null||x===undefined||x===''||typeof x==='boolean')return;const n=+x;return Number.isFinite(n)?n:undefined};
const bool=x=>x===true||x===1||x==='1'||x==='true'?true:x===false||x===0||x==='0'||x==='false'?false:undefined;
/* distance en mètres */
const dist=(a,b)=>{const R=6371e3,r=Math.PI/180,x=(b.lng-a.lng)*r*Math.cos((a.lat+b.lat)/2*r),y=(b.lat-a.lat)*r;return Math.hypot(x,y)*R};
const imei=x=>{const s=String(x==null?'':x).toUpperCase().replace(/[^A-Z0-9]/g,'');return s.length>=8&&s.length<=20?s:''};
/* heure : secondes, millisecondes ou texte ISO */
const when=(x,now)=>{let t=typeof x==='string'&&!/^\d+(\.\d+)?$/.test(x)?Date.parse(x):+x;if(!(t>0))return now;if(t<1e11)t*=1000;return Math.round(t)};
const put=(o,k,v)=>{if(v!==undefined)o[k]=v};
/* trois formes acceptées : la nôtre, celle de Traccar ({position, device}) et celle de flespi (ident, position.latitude…) */
function norm(m,now=Date.now()){if(!m||typeof m!=='object'||Array.isArray(m))return null;const o={};let lat,lng,T;
  if(m.position&&typeof m.position==='object'){const p=m.position,A=p.attributes||{},al=String(A.alarm||'')+','+String((m.event||{}).type||'');o.imei=imei((m.device||{}).uniqueId);T=p.fixTime||p.deviceTime;if(p.valid!==false){lat=num(p.latitude);lng=num(p.longitude)}const s=num(p.speed);put(o,'spd',s===undefined?s:s*1.852);
    let w=bool(A.charge);if(num(A.power)!==undefined)w=A.power>5;if(/powerCut|powerOff|tampering/i.test(al))w=false;if(/powerRestored/i.test(al))w=true;put(o,'pwr',w);put(o,'bat',num(A.batteryLevel));put(o,'ign',bool(A.ignition));if(/lowBattery/i.test(al))o.low=true;if(/jamming/i.test(al))o.jam=true;if(/\btow\b/i.test(al))o.tow=true}
  else if('ident'in m){o.imei=imei(m.ident);T=m.timestamp;if(m['position.valid']!==false){lat=num(m['position.latitude']);lng=num(m['position.longitude'])}put(o,'spd',num(m['position.speed']));let w=bool(m['external.powersource.status']);const V=num(m['external.powersource.voltage']);if(w===undefined&&V!==undefined)w=V>5;
    for(const[k,v]of Object.entries(m)){if(bool(v)!==true&&!(num(v)>0))continue;if(/jamming/i.test(k))o.jam=true;else if(/^(?:.*\.)?(?:unplug|power\.cut)/i.test(k))w=false;else if(/towing|tow\.alarm/i.test(k))o.tow=true;else if(/battery\.low/i.test(k))o.low=true}
    put(o,'pwr',w);put(o,'bat',num(m['battery.level']));put(o,'ign',bool(m['engine.ignition.status']))}
  else{o.imei=imei(m.imei||m.id);T=m.t||m.time;lat=num(m.lat);lng=num(m.lng!==undefined?m.lng:m.lon);put(o,'spd',num(m.speed!==undefined?m.speed:m.spd));put(o,'pwr',bool(m.power!==undefined?m.power:m.pwr));put(o,'bat',num(m.battery!==undefined?m.battery:m.bat));put(o,'ign',bool(m.ignition!==undefined?m.ignition:m.ign));if(bool(m.jamming))o.jam=true;if(bool(m.towing))o.tow=true}
  if(!o.imei)return null;o.t=when(T,now);if(o.t>now+6e5)o.t=now;if(lat!==undefined&&lng!==undefined&&Math.abs(lat)<=90&&Math.abs(lng)<=180&&!(lat===0&&lng===0)){o.lat=lat;o.lng=lng}return o}
/* « 22:00 » à « 05:00 » : la plage passe minuit */
const within=(h,f,t)=>f===t?false:f<t?h>=f&&h<t:h>=f||h<t;
const MOVE=120,NOISE=8;
/* un message arrive : nouvel état du boîtier et alertes à créer
   p : état d'avant ({} au début) · x : {pk:{t,lat,lng}|null (stationnement), night:{f,t}|null, zone:{lat,lng,r}|null} */
function step(p,m,x={}){p=p||{};const n={...p},al=[],has=m.lat!==undefined,newer=m.t>=(p.t||0);n.r=m.r||Date.now();
  if(m.pwr===false&&p.pwr!==false)al.push('unplug');if(newer&&m.pwr!==undefined||m.pwr===false)n.pwr=m.pwr;
  if(m.jam&&!p.jam)al.push('jam');if(newer)n.jam=!!m.jam;
  const low=m.low||(m.bat!==undefined&&m.bat<=20);if(low&&!p.low)al.push('bat');if(newer&&(m.bat!==undefined||m.low))n.low=!!low;
  if(m.tow&&!p.tow)al.push('tow');if(newer)n.tow=!!m.tow;
  if(!newer)return{st:n,al};
  n.t=m.t;for(const k of['bat','ign','spd'])if(m[k]!==undefined)n[k]=m[k];
  /* arrêté depuis : seulement avec une vitesse donnée par le boîtier */
  if(m.spd===undefined){if(has)n.vt=0,n.ar=0}else{n.vt=m.t;n.ar=m.spd<=3?p.ar||m.t:0}
  if(!has)return{st:n,al};
  const at={lat:m.lat,lng:m.lng};if(p.lat!==undefined&&dist(p,at)>60)n.ar=m.spd!==undefined&&m.spd<=3?m.t:0;n.lat=m.lat;n.lng=m.lng;n.ft=m.t;const slow=!(m.spd>=NOISE);
  /* stationnement : point de départ = dernière position du boîtier au moment où le chauffeur gare */
  if(x.pk&&m.t>=x.pk.t){if(!n.pa||n.pa.k!==x.pk.t){const near=p.lat!==undefined&&x.pk.t-(p.ft||0)<18e5;n.pa={k:x.pk.t,...(near?{lat:p.lat,lng:p.lng}:x.pk.lat!==undefined?{lat:x.pk.lat,lng:x.pk.lng}:at)}}if(dist(n.pa,at)>MOVE&&!n.pa.d){n.pa={...n.pa,d:1};al.push('move')}}else if(!x.pk)delete n.pa;
  /* nuit : le véhicule doit d'abord s'être arrêté ; il bouge ensuite, on alerte une fois */
  if(x.night&&within(hm(m.t),x.night.f,x.night.t)){if(!n.na){if(slow)n.na=p.lat!==undefined&&dist(p,at)<=MOVE?{lat:p.lat,lng:p.lng}:at;else if(p.lat!==undefined&&!(p.spd>=NOISE)&&m.t-(p.ft||0)>3e5)n.na={lat:p.lat,lng:p.lng}}
    if(n.na&&dist(n.na,at)>MOVE){if(!n.na.d&&!al.includes('move'))al.push('night');n.na=slow?{...at}:{...n.na,d:1}}}else delete n.na;
  if(x.zone){const d=dist(x.zone,at),out=p.out?d>x.zone.r*.95:d>x.zone.r+50;if(out&&!p.out)al.push('zone');n.out=out}else delete n.out;
  return{st:n,al}}
/* silence : combien de temps sans nouvelle avant d'alerter ; le second boîtier dort presque tout le temps */
const quiet=(p,min,now)=>!!(p&&p.r)&&now-p.r>min*6e4;
/* le véhicule est-il sûrement arrêté ? '' si oui, sinon la raison du refus. P : {a, b} derniers états des boîtiers
   Il faut : boîtier principal branché, nouvelles et vitesse de moins de 2 minutes, arrêt constaté, contact coupé (ou 5 minutes d'arrêt si le boîtier ne connaît pas le contact), et le second boîtier d'accord. */
const FRESH=12e4;
function halt(P,now){const a=(P||{}).a,b=(P||{}).b;if(!a||!a.r||now-a.r>FRESH||now-(a.t||0)>FRESH||now-(a.ft||0)>FRESH)return'cutold';if(!a.vt||now-a.vt>FRESH)return'cutspd';if(!a.ar)return'cutmove';if(b&&b.ft&&now-b.ft<3e5&&((b.spd>3)||(b.vt&&!b.ar)))return'cutmove';
  if(a.ign===true)return'cutign';if(now-a.ar<(a.ign===false?6e4:3e5))return'cutwait';return''}
/* blocage pour retard : '' si le contrat le permet, sinon la raison. k : contrat en vigueur · B : solde · cta : contestation ouverte ? · w : dernier avertissement {d, t} · today
   Un versement déclaré et pas encore confirmé, ou un désaccord ouvert, empêche le blocage. k.blk : jours de retard tolérés (0 : dès l'heure limite dépassée).
   Le chauffeur doit avoir été averti avant : 12 heures, ou 2 heures quand le contrat ne tolère aucun retard. */
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
function late(k,B,cta,w,today,now){if(!k||!k.ok||k.blk==null)return'cutk';if(!B.late)return'cutpaid';if(B.pend)return'cutpend';if(cta)return'cutcta';if(days(B.since,today)<k.blk)return'cuttol';if(!w||w.d!==B.since||now-w.t<(k.blk?432e5:72e5))return'cutwarn';return''}
module.exports={halt,late,days,norm,step,dist,within,quiet,imei,hm};
