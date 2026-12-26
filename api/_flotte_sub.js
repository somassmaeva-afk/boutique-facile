/* Cauriva Go · gestion de flotte : les deux formules des propriétaires · © 2026 MESMIN — Tous droits réservés
   Gratuit : véhicules, chauffeurs, contrats, versements, reçus. Protection contre le vol : chaque véhicule qui a un boîtier, par mois, selon son type.
   Réglage du Super admin : bf:money → flotte.sub {on, t, p:{moto, tricycle, voiture}}, éteint au départ. Dans la fiche du propriétaire : pt (premier boîtier posé), sub {until}, sw {u, t} (premier rappel envoyé).
   Abonnement non payé : rien ne change avant la fin, puis 7 jours de plus. Ensuite la carte, un nouveau boîtier et un nouveau blocage attendent le paiement.
   Jamais fermés : les alertes, un véhicule déclaré volé, et rendre le démarrage. Un véhicule bloqué reste bloqué, un véhicule libre reste libre. Sans rappel envoyé 7 jours avant, rien ne se ferme. */
const L=require('./_lib.js'),C=require('./_flotte_calc.js');
const PRIX={moto:2000,tricycle:3000,voiture:5000},GRACE=7,DAY=864e5,cat=c=>c==='moto'?c:c==='tricycle'||c==='trip'?'tricycle':'voiture';
const conf=()=>{const x=((L.moneyNow()||{}).flotte||{}).sub||{},q=x.p&&typeof x.p==='object'?x.p:{},p={};for(const k in PRIX)p[k]=q[k]>0?Math.round(q[k]):PRIX[k];return{on:!!x.on,p,t:+x.t||0}};
/* prix envoyés par le Super admin : tous obligatoires */
const prices=q=>{const p={};for(const k in PRIX){const n=Math.round(+((q||{})[k]));if(!(n>0&&n<=1e5))return null;p[k]=n}return p};
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/DAY);
function of(O,now=Date.now()){const c=conf(),V=Object.values(O.veh||{}).filter(v=>v.st!=='ret'&&v.trk&&(v.trk.a||v.trk.b)),n={moto:0,tricycle:0,voiture:0};for(const v of V)n[cat(v.cat)]++;const td=C.day(now),free=C.addM(C.day(Math.max(c.t||now,O.pt||now)),1),until=(O.sub||{}).until>free?O.sub.until:free,left=days(td,until),need=c.on&&!O.moi&&V.length>0;
  return{n,all:V.length,p:c.p,amt:Object.keys(n).reduce((s,k)=>s+n[k]*c.p[k],0),until,left,need,late:need&&left<0?1:0,shut:need&&left<-GRACE&&O.sw&&O.sw.u===until&&now-O.sw.t>=GRACE*DAY?1:0,stop:C.add(until,GRACE),free:O.sub?0:1}}
const shut=(O,now)=>!!of(O,now).shut;
/* un mois payé : à la suite du précédent, ou à partir d'aujourd'hui si la protection était en pause */
const next=(O,now)=>{const x=of(O,now);return C.addM(x.shut?C.day(now):x.until,1)};
/* rappels : 7 jours, 3 jours et la veille, puis à la fin, puis à la pause. Chacun une seule fois */
async function remind(O,now,{K,edO,toH,money}){const x=of(O,now);if(!x.need||x.left>7)return 0;const h=C.hm(now);if(h<'07:00'||h>'20:30')return 0;const k=x.shut?'x':x.left<0?'l':x.left<=1?'1':x.left<=3?'3':'7';if(!(await L.kv1('SET',K('ns:'+O.id+':'+x.until+':'+k),'1','NX','EX','7776000')))return 0;
  if(!O.sw||O.sw.u!==x.until)await edO(O.id,y=>{y.sw={u:x.until,t:now}});const fr=d=>d.split('-').reverse().join('/');
  await toH(O.h,k==='x'?{title:'⏸️ Protection contre le vol en pause',body:'Les alertes continuent. La carte revient dès que les '+money(x.amt)+' sont payés.',tag:'fsub'}:k==='l'?{title:'Protection contre le vol à payer : '+money(x.amt),body:'Tout continue encore quelques jours. Ouvrez Ma flotte pour payer.',tag:'fsub'}:{title:'Protection contre le vol : fin le '+fr(x.until),body:'Pour continuer : '+money(x.amt)+' par mois. Ouvrez Ma flotte pour payer.',tag:'fsub'},'own');return 1}
module.exports={PRIX,GRACE,conf,prices,of,shut,next,remind,cat};
